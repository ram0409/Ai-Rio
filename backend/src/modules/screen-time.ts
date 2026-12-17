import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { pageQuery, paginate, pastDate, rangeQuery } from '../http/common.js';
import { route } from '../http/route.js';
import { AppError } from '../lib/errors.js';
import { lastDates, localDate } from '../lib/time.js';
import { ActivityLog, AppUsageLog, ScreenTimeSession } from '../models/index.js';
import { BREAK_TYPES, currentStretch, dailyMetrics, getPreferences, sessionSeconds } from '../services/stats.js';

const CATEGORIES: [string, RegExp][] = [
  ['browser', /chrome|msedge|edge|firefox|brave|opera|safari|vivaldi/i],
  ['development', /^code|devenv|idea|pycharm|webstorm|rider|terminal|powershell|pwsh|^cmd|xcode|cursor|sublime|notepad\+\+|docker|postman/i],
  ['communication', /slack|teams|discord|zoom|outlook|thunderbird|whatsapp|telegram|skype/i],
  ['office', /winword|excel|powerpnt|onenote|notion|acrobat|libreoffice|obsidian/i],
  ['media', /spotify|vlc|music|video|netflix/i],
];
export const categorise = (app: string) => CATEGORIES.find(([, pattern]) => pattern.test(app))?.[0] ?? 'other';

async function requireConsent(userId: string) {
  const prefs = await getPreferences(userId);
  if (!prefs.privacy!.screenTimeConsent) {
    throw new AppError(403, 'Screen time monitoring is off. Turn it on in Settings, Privacy.');
  }
  return prefs;
}

const sessionBody = z
  .object({
    clientId: z.string().min(8).max(64),
    startedAt: pastDate,
    endedAt: pastDate,
    activeSeconds: z.number().int().min(0).max(86_400),
    idleSeconds: z.number().int().min(0).max(86_400).default(0),
    apps: z.array(z.object({ name: z.string().trim().min(1).max(80), seconds: z.number().int().min(0).max(86_400) })).max(100).default([]),
  })
  .refine((s) => s.endedAt >= s.startedAt, { message: 'endedAt is before startedAt', path: ['endedAt'] })
  .refine((s) => s.activeSeconds + s.idleSeconds <= (s.endedAt.getTime() - s.startedAt.getTime()) / 1000 + 120, {
    message: 'Durations exceed the session length', path: ['activeSeconds'],
  });

export const screenTimeRoutes = [
  route('post', '/screen-time/session', {
    tag: 'Screen time', summary: 'Upsert a desktop session (idempotent by clientId)', device: true, body: sessionBody,
  }, async ({ userId, body }) => {
    const prefs = await requireConsent(userId);
    const session = await ScreenTimeSession.findOneAndUpdate(
      { userId, clientId: body.clientId },
      {
        $set: { endedAt: body.endedAt, activeSeconds: body.activeSeconds, idleSeconds: body.idleSeconds },
        $setOnInsert: { source: 'desktop', startedAt: body.startedAt, localDate: localDate(body.startedAt, prefs.timezone) },
      },
      { upsert: true, returnDocument: 'after' },
    );
    if (prefs.privacy!.appTrackingConsent && body.apps.length) {
      await AppUsageLog.bulkWrite(body.apps.map((app) => ({
        updateOne: {
          filter: { sessionId: session._id, appName: app.name },
          update: {
            $set: { seconds: app.seconds },
            $setOnInsert: { userId: new mongoose.Types.ObjectId(userId), category: categorise(app.name), localDate: session.localDate },
          },
          upsert: true,
        },
      })));
    }
    return { status: 201, message: 'Session saved', data: { id: session.id } };
  }),

  route('post', '/screen-time/idle', {
    tag: 'Screen time', summary: 'Record an idle period', device: true,
    body: z.object({ startedAt: pastDate, endedAt: pastDate })
      .refine((v) => v.endedAt > v.startedAt, { message: 'endedAt must be after startedAt', path: ['endedAt'] }),
  }, async ({ userId, body }) => {
    const prefs = await requireConsent(userId);
    const minutes = Math.min(1440, Math.round((body.endedAt.getTime() - body.startedAt.getTime()) / 60_000));
    await ActivityLog.updateOne(
      { userId, type: 'idle', at: body.endedAt },
      { $setOnInsert: { durationMinutes: minutes, localDate: localDate(body.endedAt, prefs.timezone) } },
      { upsert: true },
    );
    return { status: 201, message: 'Idle time saved' };
  }),

  // The manual timer is started by the user, so it needs no monitoring consent.
  route('post', '/screen-time/timer/start', { tag: 'Screen time', summary: 'Start the manual work timer' }, async ({ userId }) => {
    const prefs = await getPreferences(userId);
    let session = await ScreenTimeSession.findOne({ userId, source: 'manual', endedAt: null });
    session ??= await ScreenTimeSession.create({
      userId, clientId: randomUUID(), source: 'manual', startedAt: new Date(), localDate: localDate(new Date(), prefs.timezone),
    });
    return { status: 201, message: 'Timer started', data: session };
  }),

  route('post', '/screen-time/timer/stop', { tag: 'Screen time', summary: 'Stop the manual work timer' }, async ({ userId }) => {
    const session = await ScreenTimeSession.findOne({ userId, source: 'manual', endedAt: null });
    if (!session) throw new AppError(409, 'The timer is not running');
    session.set({ activeSeconds: sessionSeconds(session), endedAt: new Date() });
    await session.save();
    return { message: 'Timer stopped', data: session };
  }),

  route('get', '/screen-time/today', { tag: 'Screen time', summary: "Today's usage", device: true }, async ({ userId }) => {
    const prefs = await getPreferences(userId);
    const date = localDate(new Date(), prefs.timezone);
    const [[day], sessions, breaks, stretch, timer] = await Promise.all([
      dailyMetrics(userId, [date], prefs),
      ScreenTimeSession.find({ userId, localDate: date }).sort({ startedAt: -1 }).lean(),
      ActivityLog.find({ userId, localDate: date, type: { $in: BREAK_TYPES } }).sort({ at: -1 }).limit(20).lean(),
      currentStretch(userId),
      ScreenTimeSession.findOne({ userId, source: 'manual', endedAt: null }).lean(),
    ]);
    const desktopSeen = sessions.find((s) => s.source === 'desktop' && s.endedAt && Date.now() - s.endedAt.getTime() < 3 * 60_000);
    return {
      data: {
        totalSeconds: day!.screenSeconds + day!.idleSeconds,
        activeSeconds: day!.screenSeconds,
        idleSeconds: day!.idleSeconds,
        breakCount: day!.breaks,
        breakMinutes: day!.breakMinutes,
        currentStretchSeconds: stretch,
        timerStartedAt: timer?.startedAt ?? null,
        desktopConnected: !!desktopSeen,
        trackingConsent: prefs.privacy!.screenTimeConsent,
        appTrackingConsent: prefs.privacy!.appTrackingConsent,
        breaks,
      },
    };
  }),

  route('get', '/screen-time/history', {
    tag: 'Screen time', summary: 'Daily series and paginated sessions',
    query: pageQuery.extend({ days: rangeQuery.shape.days }),
  }, async ({ userId, query }) => {
    const prefs = await getPreferences(userId);
    const days = await dailyMetrics(userId, lastDates(query.days, prefs.timezone), prefs);
    return {
      data: {
        series: days.map((d) => ({
          date: d.date, activeSeconds: d.screenSeconds, idleSeconds: d.idleSeconds, breaks: d.breaks, breakMinutes: d.breakMinutes,
        })),
        sessions: await paginate(ScreenTimeSession, { userId }, query, { startedAt: -1 }),
      },
    };
  }),

  route('get', '/screen-time/app-usage', { tag: 'Screen time', summary: 'Time by application', query: rangeQuery }, async ({ userId, query }) => {
    const prefs = await getPreferences(userId);
    const match = { userId: new mongoose.Types.ObjectId(userId), localDate: { $in: lastDates(query.days, prefs.timezone) } };
    const rows = await AppUsageLog.aggregate([
      { $match: match },
      { $group: { _id: '$appName', category: { $first: '$category' }, seconds: { $sum: '$seconds' } } },
      { $sort: { seconds: -1 } },
      { $limit: 50 },
    ]);
    const categories: Record<string, number> = {};
    for (const row of rows) categories[row.category] = (categories[row.category] ?? 0) + row.seconds;
    return {
      data: {
        apps: rows.map((r) => ({ appName: r._id, category: r.category, seconds: r.seconds })),
        categories: Object.entries(categories).map(([category, seconds]) => ({ category, seconds })),
      },
    };
  }),
];
