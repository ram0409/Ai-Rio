/** Reminder CRUD and in-app notifications. */
import { z } from 'zod';
import { dateString, hhmm, idParams, pageQuery, paginate } from '../http/common.js';
import { route } from '../http/route.js';
import { AppError, notFound } from '../lib/errors.js';
import { NotificationLog, REMINDER_TYPES, Reminder, ReminderHistory } from '../models/index.js';
import { completeReminder, dismissReminder, snoozeReminder } from '../services/reminders/engine.js';
import { nextOccurrence, type Schedule } from '../services/reminders/schedule.js';
import { writeBackToPreferences } from '../services/reminders/system.js';
import { getPreferences } from '../services/stats.js';

const days = z.array(z.number().int().min(1).max(7)).min(1).max(7);

export const scheduleSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('once'), date: dateString, time: hhmm }),
  z.object({ kind: z.literal('daily'), time: hhmm }),
  z.object({ kind: z.literal('weekly'), time: hhmm, days }),
  z.object({
    kind: z.literal('interval'),
    intervalMinutes: z.number().int().min(5).max(1440),
    windowStart: hhmm.optional(),
    windowEnd: hhmm.optional(),
    days: days.optional(),
  }),
]);

export const reminderBody = z.object({
  type: z.enum(REMINDER_TYPES),
  title: z.string().trim().min(1).max(100),
  message: z.string().trim().max(240).default(''),
  schedule: scheduleSchema,
  enabled: z.boolean().default(true),
  voice: z.boolean().default(true),
});

function firstRun(schedule: Schedule, enabled: boolean, tz: string) {
  if (!enabled) return null;
  const next = nextOccurrence(schedule, new Date(), tz);
  if (!next) throw new AppError(400, 'Choose a time in the future');
  return next;
}

export async function createReminder(userId: string, input: z.input<typeof reminderBody>, source: 'user' | 'assistant' = 'user') {
  const data = reminderBody.parse(input);
  const { timezone } = await getPreferences(userId);
  if ((await Reminder.countDocuments({ userId })) >= 100) throw new AppError(409, 'Reminder limit reached (100)');
  return Reminder.create({ ...data, userId, source, nextTriggerAt: firstRun(data.schedule, data.enabled, timezone) });
}

const snoozeBody = z.object({ minutes: z.number().int().min(1).max(240).default(10) });

export const reminderRoutes = [
  route('post', '/reminders', { tag: 'Reminders', summary: 'Add a reminder', body: reminderBody }, async ({ userId, body }) => ({
    status: 201,
    message: 'Reminder created',
    data: await createReminder(userId, body),
  })),

  route('get', '/reminders', {
    tag: 'Reminders', summary: 'List reminders', device: true,
    query: pageQuery.extend({ limit: z.coerce.number().int().min(1).max(100).default(100), type: z.enum(REMINDER_TYPES).optional() }),
  }, async ({ userId, query }) => {
    const filter = { userId, ...(query.type && { type: query.type }) };
    const { from: _from, to: _to, ...page } = query;
    return { data: await paginate(Reminder, filter, page, { enabled: -1, nextTriggerAt: 1 }) };
  }),

  route('get', '/reminders/history', { tag: 'Reminders', summary: 'Reminder activity', query: pageQuery }, async ({ userId, query }) => ({
    data: await paginate(ReminderHistory, { userId }, query, { at: -1 }),
  })),

  route('get', '/reminders/:id', { tag: 'Reminders', summary: 'Get a reminder', params: idParams }, async ({ userId, params }) => {
    const reminder = await Reminder.findOne({ _id: params.id, userId });
    if (!reminder) throw notFound('Reminder');
    return { data: reminder };
  }),

  route('put', '/reminders/:id', {
    tag: 'Reminders', summary: 'Edit, enable or disable a reminder', params: idParams,
    // No defaults here: an omitted field must stay as it is.
    body: z.object({
      type: z.enum(REMINDER_TYPES),
      title: z.string().trim().min(1).max(100),
      message: z.string().trim().max(240),
      schedule: scheduleSchema,
      enabled: z.boolean(),
      voice: z.boolean(),
    }).partial(),
  }, async ({ userId, params, body }) => {
    const reminder = await Reminder.findOne({ _id: params.id, userId });
    if (!reminder) throw notFound('Reminder');
    if (reminder.systemKey && body.schedule && body.schedule.kind !== reminder.schedule.kind) {
      throw new AppError(400, 'The repeat type of a built-in reminder cannot be changed');
    }
    reminder.set(body);
    if (body.schedule || body.enabled !== undefined) {
      const { timezone } = await getPreferences(userId);
      reminder.nextTriggerAt = firstRun(reminder.schedule as Schedule, reminder.enabled, timezone);
      reminder.snoozedUntil = null;
    }
    await reminder.save();
    await writeBackToPreferences(reminder);
    return { message: 'Reminder updated', data: reminder };
  }),

  route('delete', '/reminders/:id', {
    tag: 'Reminders', summary: 'Delete a reminder (built-in ones are turned off)', params: idParams,
  }, async ({ userId, params }) => {
    const reminder = await Reminder.findOne({ _id: params.id, userId });
    if (!reminder) throw notFound('Reminder');
    if (reminder.systemKey) {
      reminder.set({ enabled: false, nextTriggerAt: null, snoozedUntil: null });
      await reminder.save();
      await writeBackToPreferences(reminder);
      return { message: 'Built-in reminder turned off' };
    }
    await reminder.deleteOne();
    return { message: 'Reminder deleted' };
  }),

  route('post', '/reminders/:id/snooze', {
    tag: 'Reminders', summary: 'Snooze', device: true, params: idParams, body: snoozeBody,
  }, async ({ userId, params, body }) => ({
    message: `Snoozed for ${body.minutes} minutes`,
    data: await snoozeReminder(userId, params.id, body.minutes),
  })),

  route('post', '/reminders/:id/complete', { tag: 'Reminders', summary: 'Mark as done', device: true, params: idParams }, async ({ userId, params }) => ({
    message: 'Marked as done',
    data: await completeReminder(userId, params.id),
  })),

  route('post', '/reminders/:id/dismiss', { tag: 'Reminders', summary: 'Dismiss', device: true, params: idParams }, async ({ userId, params }) => {
    await dismissReminder(userId, params.id);
    return { message: 'Dismissed' };
  }),
];

export const notificationRoutes = [
  route('get', '/notifications', { tag: 'Notifications', summary: 'Recent notifications', device: true, query: pageQuery }, async ({ userId, query }) => {
    const filter = { userId, dismissedAt: null };
    const { from: _from, to: _to, ...page } = query;
    const [list, unread] = await Promise.all([
      paginate(NotificationLog, filter, page, { createdAt: -1 }),
      NotificationLog.countDocuments({ ...filter, readAt: null }),
    ]);
    return { data: { ...list, unread } };
  }),

  route('post', '/notifications/read-all', { tag: 'Notifications', summary: 'Mark all as read' }, async ({ userId }) => {
    await NotificationLog.updateMany({ userId, readAt: null }, { readAt: new Date() });
    return { message: 'All read' };
  }),

  route('post', '/notifications/:id/dismiss', { tag: 'Notifications', summary: 'Dismiss', device: true, params: idParams }, async ({ userId, params }) => {
    const now = new Date();
    const item = await NotificationLog.findOneAndUpdate({ _id: params.id, userId }, { dismissedAt: now, readAt: now });
    if (!item) throw notFound('Notification');
    if (item.reminderId && !item.actedAt) await dismissReminder(userId, String(item.reminderId)).catch(() => undefined);
    return { message: 'Dismissed' };
  }),
];
