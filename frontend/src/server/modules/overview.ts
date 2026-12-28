/** Dashboard, combined history timeline and wellness insights. */
import mongoose from 'mongoose';
import { z } from 'zod';
import { dateString, pageQuery } from '../http/common.js';
import { route } from '../http/route.js';
import { inZone, lastDates, localDate } from '../lib/time.js';
import {
  ActivityLog, EyeCareLog, MealLog, Reminder, ReminderHistory, SleepLog, User, WaterLog, WellnessInsight,
  type Preferences,
} from '../models/index.js';
import { narrate } from '../services/ai/assistant.js';
import { buildReport } from '../services/insights.js';
import { currentStretch, dailyMetrics, getPreferences } from '../services/stats.js';

const HISTORY_TYPES = ['water', 'eye', 'activity', 'sleep', 'meal', 'reminder'] as const;
type HistoryType = (typeof HISTORY_TYPES)[number];

const SOURCES: Record<HistoryType, { model: any; at: string; fields: Record<string, unknown> }> = {
  water: { model: WaterLog, at: '$loggedAt', fields: { amountMl: 1 } },
  eye: { model: EyeCareLog, at: '$at', fields: { status: 1 } },
  activity: { model: ActivityLog, at: '$at', fields: { activity: '$type', durationMinutes: 1, steps: 1 } },
  sleep: { model: SleepLog, at: '$wakeAt', fields: { durationMinutes: 1, quality: 1 } },
  meal: { model: MealLog, at: '$at', fields: { mealType: 1, description: 1 } },
  reminder: { model: ReminderHistory, at: '$at', fields: { title: 1, status: 1 } },
};

/** Merges every log collection into one newest-first, paginated timeline. */
export async function timeline(userId: string, types: HistoryType[], page: number, limit: number, from?: string, to?: string) {
  const match: Record<string, unknown> = { userId: new mongoose.Types.ObjectId(userId) };
  if (from || to) match.localDate = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const stages = (type: HistoryType) => [
    { $match: match },
    { $project: { ...SOURCES[type].fields, at: SOURCES[type].at, localDate: 1, kind: { $literal: type } } },
  ];
  const [first, ...rest] = types;
  const [result] = await SOURCES[first!].model.aggregate([
    ...stages(first!),
    ...rest.map((type) => ({ $unionWith: { coll: SOURCES[type].model.collection.name, pipeline: stages(type) } })),
    { $sort: { at: -1, _id: -1 } },
    { $facet: { items: [{ $skip: (page - 1) * limit }, { $limit: limit }], total: [{ $count: 'n' }] } },
  ]);
  const total = result.total[0]?.n ?? 0;
  return { items: result.items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) };
}

async function dashboard(userId: string, prefs: Preferences) {
  const now = new Date();
  const [user, week, stretch, upcoming, recent, eyeReminder, lastEye, report] = await Promise.all([
    User.findById(userId).lean(),
    dailyMetrics(userId, lastDates(7, prefs.timezone), prefs),
    currentStretch(userId),
    Reminder.find({ userId, enabled: true, nextTriggerAt: { $ne: null } }).sort({ nextTriggerAt: 1 }).limit(5).lean(),
    timeline(userId, [...HISTORY_TYPES], 1, 8),
    Reminder.findOne({ userId, systemKey: 'eye' }).lean(),
    EyeCareLog.findOne({ userId, status: 'completed' }).sort({ at: -1 }).lean(),
    buildReport(userId, 'daily', prefs),
  ]);
  const today = week[6]!;
  const hour = inZone(now, prefs.timezone).hour;
  return {
    greeting: hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening',
    firstName: user!.fullName.split(' ')[0],
    today,
    sittingSeconds: stretch,
    eyeBreak: {
      enabled: eyeReminder?.enabled ?? false,
      nextAt: eyeReminder?.enabled ? eyeReminder.nextTriggerAt : null,
      lastAt: lastEye?.at ?? null,
    },
    sleepTargetHours: prefs.sleepTargetHours,
    upcoming,
    recent: recent.items,
    week: week.map((d) => ({
      date: d.date, score: d.score, waterMl: d.waterMl, screenSeconds: d.screenSeconds,
      sleepMinutes: d.sleepMinutes, breaks: d.breaks,
    })),
    recommendations: report.insights,
  };
}

async function reportWithNarrative(userId: string, period: 'daily' | 'weekly', date?: string) {
  const prefs = await getPreferences(userId);
  const report = await buildReport(userId, period, prefs, date);
  const saved = await WellnessInsight.findOne({ userId, period, periodStart: report.periodStart }).lean();
  return { ...report, narrative: saved?.narrative ?? '', generatedAt: saved?.updatedAt ?? null };
}

const reportQuery = z.object({ date: dateString.optional() });

export const overviewRoutes = [
  route('get', '/dashboard', { tag: 'Dashboard', summary: 'Everything the dashboard shows' }, async ({ userId }) => ({
    data: await dashboard(userId, await getPreferences(userId)),
  })),

  route('get', '/history', {
    tag: 'History', summary: 'Combined timeline',
    query: pageQuery.extend({ type: z.enum(HISTORY_TYPES).optional() }),
  }, async ({ userId, query }) => ({
    data: await timeline(userId, query.type ? [query.type] : [...HISTORY_TYPES], query.page, query.limit, query.from, query.to),
  })),

  route('get', '/insights/daily', { tag: 'Insights', summary: 'Daily wellness report', query: reportQuery }, async ({ userId, query }) => ({
    data: await reportWithNarrative(userId, 'daily', query.date),
  })),

  route('get', '/insights/weekly', { tag: 'Insights', summary: 'Weekly wellness report', query: reportQuery }, async ({ userId, query }) => ({
    data: await reportWithNarrative(userId, 'weekly', query.date),
  })),

  route('post', '/insights/generate', {
    tag: 'Insights', summary: 'Save a report, optionally with an AI-written summary',
    body: z.object({ period: z.enum(['daily', 'weekly']), date: dateString.optional(), useAi: z.boolean().default(true) }),
  }, async ({ userId, body }) => {
    const prefs = await getPreferences(userId);
    const report = await buildReport(userId, body.period, prefs, body.date ?? localDate(new Date(), prefs.timezone));
    const ai = body.useAi ? await narrate(report, prefs) : { narrative: '', note: '' };
    const { days: _days, period, periodStart, ...rest } = report;
    await WellnessInsight.updateOne(
      { userId, period, periodStart },
      { $set: { ...rest, narrative: ai.narrative } },
      { upsert: true },
    );
    return {
      message: ai.note || 'Report generated',
      data: { ...report, narrative: ai.narrative, generatedAt: new Date() },
    };
  }),
];
