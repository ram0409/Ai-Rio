/** Reminders derived from the user's preferences (water interval, meal times, bedtime ...). */
import { DateTime } from 'luxon';
import { Reminder, UserPreferences, type Preferences, type ReminderDoc, type ReminderType } from '../../models/index.js';
import { nextOccurrence, type Schedule } from './schedule.js';

const INTERVAL_KEYS = ['water', 'eye', 'stand', 'stretch', 'walk'] as const;
const MEAL_KEYS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;
export const SYSTEM_KEYS = [...INTERVAL_KEYS, ...MEAL_KEYS, 'sleep'] as const;
export type SystemKey = (typeof SYSTEM_KEYS)[number];

const TEXT: Record<SystemKey, { type: ReminderType; en: [string, string]; ta: [string, string] }> = {
  water: { type: 'water', en: ['Drink water', 'Time for a glass of water.'], ta: ['தண்ணீர் குடிக்கவும்', 'ஒரு டம்ளர் தண்ணீர் குடிக்கும் நேரம்.'] },
  eye: { type: 'eye', en: ['Eye break', 'Look at something 20 feet away for 20 seconds.'], ta: ['கண் ஓய்வு', '20 அடி தூரத்தில் உள்ள ஒன்றை 20 வினாடிகள் பாருங்கள்.'] },
  stand: { type: 'stand', en: ['Stand up', 'You have been sitting a while. Stand up for a minute.'], ta: ['எழுந்து நில்லுங்கள்', 'நீண்ட நேரம் அமர்ந்திருக்கிறீர்கள். ஒரு நிமிடம் எழுந்து நில்லுங்கள்.'] },
  stretch: { type: 'stretch', en: ['Stretch', 'Stretch your neck, shoulders and wrists.'], ta: ['உடலை நீட்டுங்கள்', 'கழுத்து, தோள்கள், மணிக்கட்டுகளை நீட்டுங்கள்.'] },
  walk: { type: 'walk', en: ['Take a walk', 'A short walk will help you reset.'], ta: ['சிறிது நடங்கள்', 'ஒரு சிறு நடை புத்துணர்ச்சி தரும்.'] },
  breakfast: { type: 'food', en: ['Breakfast', 'Time for breakfast.'], ta: ['காலை உணவு', 'காலை உணவு நேரம்.'] },
  lunch: { type: 'food', en: ['Lunch', 'Time for lunch.'], ta: ['மதிய உணவு', 'மதிய உணவு நேரம்.'] },
  dinner: { type: 'food', en: ['Dinner', 'Time for dinner.'], ta: ['இரவு உணவு', 'இரவு உணவு நேரம்.'] },
  snack: { type: 'food', en: ['Snack', 'Time for a healthy snack.'], ta: ['சிற்றுண்டி', 'ஆரோக்கியமான சிற்றுண்டி நேரம்.'] },
  sleep: { type: 'sleep', en: ['Wind down', 'Bedtime is in 30 minutes. Start winding down.'], ta: ['ஓய்வெடுங்கள்', 'இன்னும் 30 நிமிடங்களில் தூங்கும் நேரம்.'] },
};

function desired(prefs: Preferences, key: SystemKey): { schedule: Schedule; enabled: boolean } {
  if ((INTERVAL_KEYS as readonly string[]).includes(key)) {
    const pref = prefs.reminders![key as (typeof INTERVAL_KEYS)[number]]!;
    const water = key === 'water';
    return {
      enabled: pref.enabled,
      schedule: {
        kind: 'interval',
        intervalMinutes: pref.intervalMinutes,
        // Water is useful all day; movement and eye breaks only matter during work.
        windowStart: water ? prefs.wakeTime : prefs.workStart,
        windowEnd: water ? prefs.sleepTime : prefs.workEnd,
        days: water ? [1, 2, 3, 4, 5, 6, 7] : [...prefs.workDays],
      },
    };
  }
  if (key === 'sleep') {
    const windDown = DateTime.fromFormat(prefs.sleepTime, 'HH:mm').minus({ minutes: 30 }).toFormat('HH:mm');
    return { enabled: prefs.reminders!.sleep!.enabled, schedule: { kind: 'daily', time: windDown } };
  }
  const meal = prefs.mealSchedule![key as (typeof MEAL_KEYS)[number]]!;
  return { enabled: prefs.reminders!.meals!.enabled && meal.enabled, schedule: { kind: 'daily', time: meal.time } };
}

const signature = (s: Schedule) =>
  JSON.stringify([s.kind, s.time, s.intervalMinutes, s.windowStart, s.windowEnd, s.days?.length ? [...s.days] : null]);

export async function syncSystemReminders(userId: string, keys: readonly SystemKey[] = SYSTEM_KEYS) {
  const prefs = await UserPreferences.findOne({ userId }).lean<Preferences>();
  if (!prefs) return;
  const existing = await Reminder.find({ userId, systemKey: { $in: [...keys] } });
  const now = new Date();

  for (const key of keys) {
    const { schedule, enabled } = desired(prefs, key);
    const [title, message] = TEXT[key][prefs.language];
    const current = existing.find((r) => r.systemKey === key);
    const next = enabled ? nextOccurrence(schedule, now, prefs.timezone) : null;

    if (!current) {
      await Reminder.updateOne(
        { userId, systemKey: key },
        { $setOnInsert: { type: TEXT[key].type, title, message, schedule, enabled, source: 'system', nextTriggerAt: next } },
        { upsert: true },
      );
      continue;
    }
    // Leave the countdown alone unless timing actually changed.
    const changed = current.enabled !== enabled || signature(current.schedule as Schedule) !== signature(schedule);
    current.set({ title, message });
    if (changed) current.set({ schedule, enabled, nextTriggerAt: next, snoozedUntil: null });
    await current.save();
  }
}

/** Keeps preferences in step when a system reminder is edited from the reminders screen. */
export async function writeBackToPreferences(reminder: ReminderDoc) {
  const key = reminder.systemKey as SystemKey | undefined;
  if (!key) return;
  const set: Record<string, unknown> = {};
  if ((INTERVAL_KEYS as readonly string[]).includes(key)) {
    set[`reminders.${key}.enabled`] = reminder.enabled;
    if (reminder.schedule.intervalMinutes) set[`reminders.${key}.intervalMinutes`] = reminder.schedule.intervalMinutes;
  } else if (key === 'sleep') {
    set['reminders.sleep.enabled'] = reminder.enabled;
  } else {
    set[`mealSchedule.${key}.enabled`] = reminder.enabled;
    if (reminder.enabled) set['reminders.meals.enabled'] = true;
    if (reminder.schedule.time) set[`mealSchedule.${key}.time`] = reminder.schedule.time;
  }
  await UserPreferences.updateOne({ userId: reminder.userId }, { $set: set });
}

/** Recomputes the next run of every enabled reminder, e.g. after a timezone change. */
export async function rescheduleAll(userId: string, tz: string) {
  const now = new Date();
  for (const reminder of await Reminder.find({ userId, enabled: true })) {
    reminder.nextTriggerAt = nextOccurrence(reminder.schedule as Schedule, now, tz);
    reminder.snoozedUntil = null;
    await reminder.save();
  }
}
