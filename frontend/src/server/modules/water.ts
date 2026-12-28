import { z } from 'zod';
import { idParams, pageQuery, paginate, pastDate, rangeQuery } from '../http/common.js';
import { route } from '../http/route.js';
import { notFound } from '../lib/errors.js';
import { lastDates, localDate } from '../lib/time.js';
import { Reminder, WaterLog } from '../models/index.js';
import { dailyMetrics, getPreferences } from '../services/stats.js';
import { updatePreferences } from './users.js';

export async function logWater(
  userId: string, amountMl: number, source: 'manual' | 'assistant' | 'reminder' = 'manual', loggedAt = new Date(),
) {
  const prefs = await getPreferences(userId);
  const date = localDate(loggedAt, prefs.timezone);
  const log = await WaterLog.create({ userId, amountMl, loggedAt, localDate: date, source });
  const logs = await WaterLog.find({ userId, localDate: date }).lean();
  return {
    id: log.id as string,
    amount: amountMl,
    unit: 'ml' as const,
    totalMl: logs.reduce((n, l) => n + l.amountMl, 0),
    targetMl: prefs.waterTargetMl,
  };
}

export const waterRoutes = [
  route('post', '/water/log', {
    tag: 'Water', summary: 'Record water intake', device: true,
    body: z.object({ amountMl: z.number().int().min(1).max(3000), loggedAt: pastDate.optional() }),
  }, async ({ userId, body }) => ({
    status: 201,
    message: 'Water intake saved successfully',
    data: await logWater(userId, body.amountMl, 'manual', body.loggedAt),
  })),

  route('get', '/water/today', { tag: 'Water', summary: "Today's intake" }, async ({ userId }) => {
    const prefs = await getPreferences(userId);
    const [logs, reminder] = await Promise.all([
      WaterLog.find({ userId, localDate: localDate(new Date(), prefs.timezone) }).sort({ loggedAt: -1 }).lean(),
      Reminder.findOne({ userId, systemKey: 'water' }).lean(),
    ]);
    const totalMl = logs.reduce((n, l) => n + l.amountMl, 0);
    return {
      data: {
        totalMl,
        targetMl: prefs.waterTargetMl,
        remainingMl: Math.max(0, prefs.waterTargetMl - totalMl),
        percent: Math.round((totalMl / prefs.waterTargetMl) * 100),
        logs,
        reminder: {
          enabled: prefs.reminders!.water!.enabled,
          intervalMinutes: prefs.reminders!.water!.intervalMinutes,
          nextAt: reminder?.enabled ? reminder.nextTriggerAt : null,
          id: reminder ? String(reminder._id) : null,
        },
      },
    };
  }),

  route('get', '/water/history', { tag: 'Water', summary: 'Intake history', query: pageQuery }, async ({ userId, query }) => ({
    data: await paginate(WaterLog, { userId }, query, { loggedAt: -1 }),
  })),

  route('put', '/water/goal', {
    tag: 'Water', summary: 'Set target and reminder interval',
    body: z.object({
      dailyTargetMl: z.number().int().min(500).max(8000).optional(),
      reminderIntervalMinutes: z.number().int().min(5).max(480).optional(),
      reminderEnabled: z.boolean().optional(),
    }),
  }, async ({ userId, body }) => {
    const water = {
      ...(body.reminderIntervalMinutes && { intervalMinutes: body.reminderIntervalMinutes }),
      ...(body.reminderEnabled !== undefined && { enabled: body.reminderEnabled }),
    };
    const prefs = await updatePreferences(userId, {
      ...(body.dailyTargetMl && { waterTargetMl: body.dailyTargetMl }),
      ...(Object.keys(water).length && { reminders: { water } }),
    });
    return { message: 'Water goal saved', data: { targetMl: prefs.waterTargetMl, reminder: prefs.reminders!.water } };
  }),

  route('get', '/water/summary', { tag: 'Water', summary: 'Daily totals for charts', query: rangeQuery }, async ({ userId, query }) => {
    const prefs = await getPreferences(userId);
    const days = await dailyMetrics(userId, lastDates(query.days, prefs.timezone), prefs);
    const tracked = days.filter((d) => d.waterMl > 0);
    return {
      data: {
        series: days.map((d) => ({ date: d.date, totalMl: d.waterMl, targetMl: d.waterTargetMl })),
        averageMl: tracked.length ? Math.round(tracked.reduce((n, d) => n + d.waterMl, 0) / tracked.length) : 0,
        goalMetDays: days.filter((d) => d.waterMl >= d.waterTargetMl).length,
      },
    };
  }),

  route('delete', '/water/log/:id', { tag: 'Water', summary: 'Remove an entry', params: idParams }, async ({ userId, params }) => {
    if (!(await WaterLog.findOneAndDelete({ _id: params.id, userId }))) throw notFound('Entry');
    return { message: 'Entry removed' };
  }),
];
