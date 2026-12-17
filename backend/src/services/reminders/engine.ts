/** Fires due reminders. Runs on the server, so it does not depend on any open screen. */
import { logger } from '../../lib/logger.js';
import { localDate } from '../../lib/time.js';
import { AppError, notFound } from '../../lib/errors.js';
import {
  ActivityLog, EyeCareLog, NotificationLog, Reminder, ReminderHistory, UserPreferences, WaterLog,
  type Preferences, type ReminderDoc,
} from '../../models/index.js';
import { publish } from '../realtime.js';
import { BREAK_TYPES } from '../stats.js';
import { isQuiet, nextOccurrence, quietEnd, type Schedule } from './schedule.js';

const LATE_LIMIT_MS = 15 * 60_000;

type HistoryStatus = 'triggered' | 'completed' | 'snoozed' | 'dismissed' | 'missed';

async function recordHistory(reminder: ReminderDoc, status: HistoryStatus, tz: string, at = new Date()) {
  await ReminderHistory.create({
    userId: reminder.userId, reminderId: reminder._id, type: reminder.type, title: reminder.title,
    status, at, localDate: localDate(at, tz),
  });
}

/**
 * Don't nag about something the user just did. Returns `null` to deliver, otherwise the time to try again.
 */
async function alreadyDone(reminder: ReminderDoc, prefs: Preferences, now: Date, fallback: Date | null) {
  const key = reminder.systemKey;
  if (!key || reminder.schedule.kind !== 'interval') return null;
  const interval = reminder.schedule.intervalMinutes! * 60_000;
  const since = new Date(now.getTime() - interval / 2);
  const userId = reminder.userId;
  let last: Date | undefined;

  if (key === 'water') {
    const [total] = await WaterLog.aggregate([
      { $match: { userId, localDate: localDate(now, prefs.timezone) } },
      { $group: { _id: null, ml: { $sum: '$amountMl' } } },
    ]);
    if ((total?.ml ?? 0) >= prefs.waterTargetMl) return { retryAt: fallback };
    last = (await WaterLog.findOne({ userId, loggedAt: { $gte: since } }).sort({ loggedAt: -1 }))?.loggedAt;
  } else if (key === 'eye') {
    last = (await EyeCareLog.findOne({ userId, status: 'completed', at: { $gte: since } }).sort({ at: -1 }))?.at;
  } else if (['stand', 'stretch', 'walk'].includes(key)) {
    const types: (typeof BREAK_TYPES)[number][] = ['stand', 'stretch', 'walk', 'break', 'idle'];
    last = (await ActivityLog.findOne({ userId, type: { $in: types }, at: { $gte: since } }).sort({ at: -1 }))?.at;
  }
  return last ? { retryAt: nextOccurrence(reminder.schedule as Schedule, last, prefs.timezone) } : null;
}

async function fire(reminder: ReminderDoc, prefs: Preferences, now: Date): Promise<boolean> {
  const tz = prefs.timezone;
  const schedule = reminder.schedule as Schedule;
  const scheduledFor = reminder.nextTriggerAt!;
  const oneOff = schedule.kind === 'once' || !!reminder.snoozedUntil;
  let next = schedule.kind === 'once' ? null : nextOccurrence(schedule, now, tz);
  let outcome: 'deliver' | 'skip' | 'missed' = 'deliver';

  const quiet = prefs.quietHours as { enabled: boolean; start: string; end: string };
  if (reminder.type !== 'sleep' && isQuiet(now, quiet, tz)) {
    outcome = 'skip';
    if (oneOff) next = quietEnd(now, quiet, tz); // hold it until quiet hours end
  } else if (!oneOff && now.getTime() - scheduledFor.getTime() > LATE_LIMIT_MS) {
    outcome = 'missed'; // the server was down; don't send a burst of stale reminders
  } else if (!oneOff) {
    const done = await alreadyDone(reminder, prefs, now, next);
    if (done) {
      outcome = 'skip';
      next = done.retryAt;
    }
  }

  // Claim atomically so two workers (or a concurrent edit) cannot fire it twice.
  const claim = await Reminder.updateOne(
    { _id: reminder._id, enabled: true, nextTriggerAt: scheduledFor },
    { $set: { nextTriggerAt: next, snoozedUntil: null, ...(outcome === 'deliver' && { lastTriggeredAt: now }) } },
  );
  if (!claim.modifiedCount || outcome === 'skip') return false;

  await recordHistory(reminder, outcome === 'missed' ? 'missed' : 'triggered', tz, now);
  if (outcome === 'missed') return false;

  const notification = await NotificationLog.create({
    userId: reminder.userId, reminderId: reminder._id, type: reminder.type,
    title: reminder.title, message: reminder.message,
  });
  const channels = prefs.notifications!;
  publish(String(reminder.userId), {
    type: 'notification',
    notification: notification.toObject(),
    channels: { browser: channels.browser, desktop: channels.desktop, voice: channels.voice && reminder.voice },
    language: prefs.language,
  });
  return true;
}

export async function processDueReminders(now = new Date()): Promise<number> {
  const due = await Reminder.find({ enabled: true, nextTriggerAt: { $ne: null, $lte: now } }).limit(500);
  const cache = new Map<string, Preferences | null>();
  let delivered = 0;
  for (const reminder of due) {
    const id = String(reminder.userId);
    try {
      if (!cache.has(id)) cache.set(id, await UserPreferences.findOne({ userId: id }).lean<Preferences>());
      const prefs = cache.get(id);
      if (prefs && (await fire(reminder, prefs, now))) delivered++;
    } catch (err) {
      logger.error({ err, reminderId: reminder.id }, 'Reminder failed');
    }
  }
  return delivered;
}

/* ---------- user actions ---------- */

async function owned(userId: string, id: string) {
  const [reminder, prefs] = await Promise.all([
    Reminder.findOne({ _id: id, userId }),
    UserPreferences.findOne({ userId }),
  ]);
  if (!reminder) throw notFound('Reminder');
  return { reminder, tz: prefs?.timezone ?? 'UTC' };
}

async function markNotifications(userId: string, reminderId: string) {
  await NotificationLog.updateMany(
    { userId, reminderId, actedAt: null },
    { $set: { actedAt: new Date(), readAt: new Date() } },
  );
  publish(userId, { type: 'notifications-changed' });
}

export async function snoozeReminder(userId: string, id: string, minutes: number) {
  const { reminder, tz } = await owned(userId, id);
  if (!reminder.enabled) throw new AppError(409, 'This reminder is turned off');
  const until = new Date(Date.now() + minutes * 60_000);
  reminder.set({ nextTriggerAt: until, snoozedUntil: until });
  await reminder.save();
  await recordHistory(reminder, 'snoozed', tz);
  await markNotifications(userId, id);
  return reminder;
}

export async function completeReminder(userId: string, id: string) {
  const { reminder, tz } = await owned(userId, id);
  if (reminder.schedule.kind === 'once') reminder.set({ enabled: false, nextTriggerAt: null, snoozedUntil: null });
  else if (reminder.enabled) {
    reminder.set({ nextTriggerAt: nextOccurrence(reminder.schedule as Schedule, new Date(), tz), snoozedUntil: null });
  }
  await reminder.save();
  await recordHistory(reminder, 'completed', tz);
  await markNotifications(userId, id);
  return reminder;
}

export async function dismissReminder(userId: string, id: string) {
  const { reminder, tz } = await owned(userId, id);
  await recordHistory(reminder, 'dismissed', tz);
}
