/** Eye care, activity, sleep and meals. */
import { DateTime } from 'luxon';
import { z } from 'zod';
import { hhmm, idParams, pageQuery, paginate, pastDate, rangeQuery } from '../http/common.js';
import { route } from '../http/route.js';
import { AppError, notFound } from '../lib/errors.js';
import { lastDates, localDate } from '../lib/time.js';
import { ActivityLog, EyeCareLog, MEAL_TYPES, MealLog, Reminder, SleepLog, type ReminderType } from '../models/index.js';
import { currentStretch, dailyMetrics, getPreferences, todayMetrics } from '../services/stats.js';
import { updatePreferences } from './users.js';

async function dateFor(userId: string, at: Date) {
  return localDate(at, (await getPreferences(userId)).timezone);
}

async function series(userId: string, days: number) {
  const prefs = await getPreferences(userId);
  return { prefs, days: await dailyMetrics(userId, lastDates(days, prefs.timezone), prefs) };
}

const removeOwn = (model: any, tag: string, path: string) =>
  route('delete', path, { tag, summary: 'Remove an entry', params: idParams }, async ({ userId, params }) => {
    if (!(await model.findOneAndDelete({ _id: params.id, userId }))) throw notFound('Entry');
    return { message: 'Entry removed' };
  });

const withRange = pageQuery.extend({ days: rangeQuery.shape.days });

/* ---------- eye care ---------- */
async function eyeSettings(userId: string) {
  const prefs = await getPreferences(userId);
  return {
    enabled: prefs.reminders!.eye!.enabled,
    intervalMinutes: prefs.reminders!.eye!.intervalMinutes,
    durationSeconds: prefs.eyeCare!.durationSeconds,
    blinkReminder: prefs.eyeCare!.blinkReminder,
  };
}

export const eyeCareRoutes = [
  route('get', '/eye-care/settings', { tag: 'Eye care', summary: 'Get settings' }, async ({ userId }) => {
    const [settings, reminder, last, today] = await Promise.all([
      eyeSettings(userId),
      Reminder.findOne({ userId, systemKey: 'eye' }).lean(),
      EyeCareLog.findOne({ userId, status: 'completed' }).sort({ at: -1 }).lean(),
      getPreferences(userId).then((p) => todayMetrics(userId, p)),
    ]);
    return {
      data: {
        ...settings,
        nextBreakAt: reminder?.enabled ? reminder.nextTriggerAt : null,
        lastBreakAt: last?.at ?? null,
        todayCompleted: today.eyeCompleted,
        todaySkipped: today.eyeSkipped,
      },
    };
  }),

  route('put', '/eye-care/settings', {
    tag: 'Eye care', summary: 'Update settings',
    body: z.object({
      enabled: z.boolean(), intervalMinutes: z.number().int().min(5).max(240),
      durationSeconds: z.number().int().min(10).max(300), blinkReminder: z.boolean(),
    }).partial(),
  }, async ({ userId, body }) => {
    const { enabled, intervalMinutes, ...eyeCare } = body;
    const eye = { ...(enabled !== undefined && { enabled }), ...(intervalMinutes && { intervalMinutes }) };
    await updatePreferences(userId, { eyeCare, ...(Object.keys(eye).length && { reminders: { eye } }) });
    return { message: 'Eye care settings saved', data: await eyeSettings(userId) };
  }),

  route('post', '/eye-care/break', {
    tag: 'Eye care', summary: 'Record a break', device: true,
    body: z.object({
      status: z.enum(['completed', 'skipped', 'snoozed']),
      durationSeconds: z.number().int().min(0).max(600).default(0),
      snoozeMinutes: z.number().int().min(1).max(60).optional(),
    }),
  }, async ({ userId, body }) => {
    const at = new Date();
    const log = await EyeCareLog.create({
      userId, status: body.status, durationSeconds: body.durationSeconds, at, localDate: await dateFor(userId, at),
    });
    const reminder = await Reminder.findOne({ userId, systemKey: 'eye', enabled: true });
    if (reminder) {
      if (body.status === 'snoozed') {
        const until = new Date(at.getTime() + (body.snoozeMinutes ?? 5) * 60_000);
        reminder.set({ nextTriggerAt: until, snoozedUntil: until });
      } else if (body.status === 'completed') {
        // Restart the countdown from this break.
        reminder.set({ nextTriggerAt: new Date(at.getTime() + reminder.schedule.intervalMinutes! * 60_000), snoozedUntil: null });
      }
      await reminder.save();
    }
    return { status: 201, message: 'Break recorded', data: log };
  }),

  route('get', '/eye-care/history', { tag: 'Eye care', summary: 'Break history', query: withRange }, async ({ userId, query }) => {
    const { days } = await series(userId, query.days);
    return {
      data: {
        series: days.map((d) => ({ date: d.date, completed: d.eyeCompleted, skipped: d.eyeSkipped })),
        ...(await paginate(EyeCareLog, { userId }, query, { at: -1 })),
      },
    };
  }),
];

/* ---------- activity ---------- */
const movementReminderTypes: ReminderType[] = ['stand', 'stretch', 'walk'];

export const activityRoutes = [
  route('post', '/activity/log', {
    tag: 'Activity', summary: 'Record activity you did', device: true,
    body: z.object({
      type: z.enum(['stand', 'stretch', 'walk', 'exercise', 'steps']),
      durationMinutes: z.number().int().min(0).max(600).default(0),
      steps: z.number().int().min(0).max(100_000).default(0),
      note: z.string().trim().max(200).optional(),
      at: pastDate.optional(),
    }).refine((v) => v.type !== 'steps' || v.steps > 0, { message: 'Enter your step count', path: ['steps'] }),
  }, async ({ userId, body }) => {
    const at = body.at ?? new Date();
    const log = await ActivityLog.create({ ...body, userId, at, localDate: await dateFor(userId, at) });
    return { status: 201, message: 'Activity saved', data: log };
  }),

  route('post', '/activity/break', {
    tag: 'Activity', summary: 'Record a break', device: true,
    body: z.object({ durationMinutes: z.number().int().min(1).max(240).default(5), note: z.string().trim().max(200).optional() }),
  }, async ({ userId, body }) => {
    const at = new Date();
    const log = await ActivityLog.create({ ...body, type: 'break', userId, at, localDate: await dateFor(userId, at) });
    return { status: 201, message: 'Break recorded', data: log };
  }),

  route('get', '/activity/today', { tag: 'Activity', summary: "Today's activity" }, async ({ userId }) => {
    const prefs = await getPreferences(userId);
    const date = localDate(new Date(), prefs.timezone);
    const [day, logs, sitting, reminders] = await Promise.all([
      todayMetrics(userId, prefs),
      ActivityLog.find({ userId, localDate: date }).sort({ at: -1 }).limit(100).lean(),
      currentStretch(userId),
      Reminder.find({ userId, type: { $in: movementReminderTypes } }).sort({ createdAt: 1 }).lean(),
    ]);
    return {
      data: {
        breaks: day.breaks, breakMinutes: day.breakMinutes, walkMinutes: day.walkMinutes, steps: day.steps,
        sittingSeconds: sitting, logs, reminders,
      },
    };
  }),

  route('get', '/activity/history', { tag: 'Activity', summary: 'Activity history', query: withRange }, async ({ userId, query }) => {
    const { days } = await series(userId, query.days);
    return {
      data: {
        series: days.map((d) => ({ date: d.date, breaks: d.breaks, walkMinutes: d.walkMinutes, steps: d.steps })),
        ...(await paginate(ActivityLog, { userId }, query, { at: -1 })),
      },
    };
  }),

  removeOwn(ActivityLog, 'Activity', '/activity/log/:id'),
];

/* ---------- sleep ---------- */
/** Average clock time, treating times after noon as "before midnight". */
function averageClock(dates: Date[], tz: string): string | null {
  if (!dates.length) return null;
  const minutes = dates.map((d) => {
    const t = DateTime.fromJSDate(d).setZone(tz);
    const m = t.hour * 60 + t.minute;
    return m < 720 ? m + 1440 : m;
  });
  const avg = Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) % 1440;
  return `${String(Math.floor(avg / 60)).padStart(2, '0')}:${String(avg % 60).padStart(2, '0')}`;
}

export const sleepRoutes = [
  route('post', '/sleep/log', {
    tag: 'Sleep', summary: 'Record a night of sleep',
    body: z.object({
      sleepAt: pastDate,
      wakeAt: pastDate,
      quality: z.number().int().min(1).max(5).optional(),
      note: z.string().trim().max(200).optional(),
    })
      .refine((v) => v.wakeAt > v.sleepAt, { message: 'Wake time must be after sleep time', path: ['wakeAt'] })
      .refine((v) => v.wakeAt.getTime() - v.sleepAt.getTime() <= 20 * 3_600_000, { message: 'Longer than 20 hours', path: ['wakeAt'] }),
  }, async ({ userId, body }) => {
    if (await SleepLog.exists({ userId, sleepAt: { $lt: body.wakeAt }, wakeAt: { $gt: body.sleepAt } })) {
      throw new AppError(409, 'You already have sleep recorded for part of that time');
    }
    const log = await SleepLog.create({
      ...body, userId,
      durationMinutes: Math.max(1, Math.round((body.wakeAt.getTime() - body.sleepAt.getTime()) / 60_000)),
      localDate: await dateFor(userId, body.wakeAt),
    });
    return { status: 201, message: 'Sleep saved', data: log };
  }),

  route('get', '/sleep/today', { tag: 'Sleep', summary: "Last night's sleep" }, async ({ userId }) => {
    const prefs = await getPreferences(userId);
    const logs = await SleepLog.find({ userId, localDate: localDate(new Date(), prefs.timezone) }).sort({ wakeAt: -1 }).lean();
    return {
      data: {
        logs,
        totalMinutes: logs.reduce((n, l) => n + l.durationMinutes, 0),
        targetHours: prefs.sleepTargetHours,
        schedule: { sleepTime: prefs.sleepTime, wakeTime: prefs.wakeTime, reminder: prefs.reminders!.sleep!.enabled },
      },
    };
  }),

  route('get', '/sleep/history', { tag: 'Sleep', summary: 'Sleep history', query: pageQuery }, async ({ userId, query }) => ({
    data: await paginate(SleepLog, { userId }, query, { wakeAt: -1 }),
  })),

  route('get', '/sleep/summary', { tag: 'Sleep', summary: 'Sleep analytics', query: rangeQuery }, async ({ userId, query }) => {
    const { prefs, days } = await series(userId, query.days);
    const logs = await SleepLog.find({ userId, localDate: { $in: days.map((d) => d.date) } }).lean();
    const nights = days.filter((d) => d.sleepMinutes !== null);
    return {
      data: {
        series: days.map((d) => ({ date: d.date, minutes: d.sleepMinutes })),
        targetMinutes: prefs.sleepTargetHours * 60,
        averageMinutes: nights.length ? Math.round(nights.reduce((n, d) => n + d.sleepMinutes!, 0) / nights.length) : null,
        nightsRecorded: nights.length,
        nightsOnTarget: nights.filter((d) => d.sleepMinutes! >= prefs.sleepTargetHours * 60).length,
        averageBedtime: averageClock(logs.map((l) => l.sleepAt), prefs.timezone),
        averageWakeTime: averageClock(logs.map((l) => l.wakeAt), prefs.timezone),
      },
    };
  }),

  removeOwn(SleepLog, 'Sleep', '/sleep/log/:id'),
];

/* ---------- meals ---------- */
const SUGGESTIONS: { meal: string; diet: 'any' | 'vegetarian' | 'vegan'; name: string; why: string }[] = [
  { meal: 'breakfast', diet: 'vegan', name: 'Ragi porridge with fruit', why: 'Slow energy and calcium' },
  { meal: 'breakfast', diet: 'vegan', name: 'Idli with sambar', why: 'Fermented, light and has lentil protein' },
  { meal: 'breakfast', diet: 'vegetarian', name: 'Curd oats with nuts', why: 'Protein and fibre' },
  { meal: 'breakfast', diet: 'any', name: 'Vegetable omelette and wholegrain toast', why: 'Protein keeps you full' },
  { meal: 'lunch', diet: 'vegan', name: 'Brown rice, dal and two vegetables', why: 'Balanced plate with fibre' },
  { meal: 'lunch', diet: 'vegetarian', name: 'Millet bowl with paneer and greens', why: 'Protein with low glycaemic grain' },
  { meal: 'lunch', diet: 'any', name: 'Grilled fish or chicken with salad and rice', why: 'Lean protein' },
  { meal: 'dinner', diet: 'vegan', name: 'Vegetable soup with chapati', why: 'Light and easy before sleep' },
  { meal: 'dinner', diet: 'vegetarian', name: 'Vegetable khichdi with curd', why: 'Gentle on digestion' },
  { meal: 'dinner', diet: 'any', name: 'Egg curry with chapati and greens', why: 'Protein and iron' },
  { meal: 'snack', diet: 'vegan', name: 'Roasted chana or peanuts', why: 'Crunchy and filling' },
  { meal: 'snack', diet: 'vegan', name: 'Seasonal fruit', why: 'Vitamins and water' },
  { meal: 'snack', diet: 'vegetarian', name: 'Buttermilk', why: 'Hydrating and light' },
];
const DIET_RANK = { vegan: 0, vegetarian: 1, any: 2 };

export const mealRoutes = [
  route('post', '/meals/log', {
    tag: 'Meals', summary: 'Record a meal', device: true,
    body: z.object({
      mealType: z.enum(MEAL_TYPES),
      description: z.string().trim().max(200).default(''),
      healthy: z.boolean().optional(),
      at: pastDate.optional(),
    }),
  }, async ({ userId, body }) => {
    const at = body.at ?? new Date();
    const log = await MealLog.create({ ...body, userId, at, localDate: await dateFor(userId, at) });
    return { status: 201, message: 'Meal saved', data: log };
  }),

  route('get', '/meals/today', { tag: 'Meals', summary: "Today's meals and schedule" }, async ({ userId }) => {
    const prefs = await getPreferences(userId);
    const logs = await MealLog.find({ userId, localDate: localDate(new Date(), prefs.timezone) }).sort({ at: -1 }).lean();
    return { data: { logs, schedule: prefs.mealSchedule, remindersEnabled: prefs.reminders!.meals!.enabled } };
  }),

  route('get', '/meals/history', { tag: 'Meals', summary: 'Meal history', query: pageQuery }, async ({ userId, query }) => ({
    data: await paginate(MealLog, { userId }, query, { at: -1 }),
  })),

  route('put', '/meals/schedule', {
    tag: 'Meals', summary: 'Set meal times and reminders',
    body: z.object({
      remindersEnabled: z.boolean().optional(),
      breakfast: z.object({ enabled: z.boolean(), time: hhmm }).optional(),
      lunch: z.object({ enabled: z.boolean(), time: hhmm }).optional(),
      dinner: z.object({ enabled: z.boolean(), time: hhmm }).optional(),
      snack: z.object({ enabled: z.boolean(), time: hhmm }).optional(),
    }),
  }, async ({ userId, body }) => {
    const { remindersEnabled, ...mealSchedule } = body;
    const prefs = await updatePreferences(userId, {
      mealSchedule,
      ...(remindersEnabled !== undefined && { reminders: { meals: { enabled: remindersEnabled } } }),
    });
    return { message: 'Meal schedule saved', data: prefs.mealSchedule };
  }),

  route('get', '/meals/suggestions', {
    tag: 'Meals', summary: 'Simple food ideas (general guidance, not dietary advice)',
    query: z.object({ mealType: z.enum(MEAL_TYPES).optional() }),
  }, async ({ userId, query }) => {
    const diet = (await getPreferences(userId)).dietPreference;
    return {
      data: SUGGESTIONS.filter((s) => DIET_RANK[s.diet] <= DIET_RANK[diet] && (!query.mealType || s.meal === query.mealType)),
    };
  }),

  removeOwn(MealLog, 'Meals', '/meals/log/:id'),
];
