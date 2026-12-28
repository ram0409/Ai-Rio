/** All dashboard and report numbers are derived here from stored records. */
import mongoose from 'mongoose';
import { localDate } from '../lib/time';
import {
  ACTIVITY_TYPES, ActivityLog, EyeCareLog, MealLog, ReminderHistory, ScreenTimeSession, SleepLog, UserPreferences, WaterLog,
  type Preferences,
} from '../models/index';
import { AppError } from '../lib/errors';

export async function getPreferences(userId: string): Promise<Preferences> {
  // Not lean: hydrating fills in defaults for settings added after the account was created.
  const prefs = await UserPreferences.findOne({ userId });
  if (!prefs) throw new AppError(404, 'Preferences not found');
  return prefs.toObject() as Preferences;
}

export const BREAK_TYPES: (typeof ACTIVITY_TYPES)[number][] = ['stand', 'stretch', 'walk', 'exercise', 'break', 'idle'];
const MAX_TIMER_SECONDS = 12 * 3600;

export const sessionSeconds = (s: { source: string; startedAt: Date; endedAt?: Date | null; activeSeconds: number }) =>
  s.source === 'manual' && !s.endedAt
    ? Math.min(MAX_TIMER_SECONDS, Math.max(0, Math.round((Date.now() - s.startedAt.getTime()) / 1000)))
    : s.activeSeconds;

export interface DayMetrics {
  date: string;
  waterMl: number;
  waterTargetMl: number;
  screenSeconds: number;
  idleSeconds: number;
  eyeCompleted: number;
  eyeSkipped: number;
  breaks: number;
  breakMinutes: number;
  walkMinutes: number;
  steps: number;
  sleepMinutes: number | null;
  meals: number;
  remindersTriggered: number;
  remindersCompleted: number;
  habitsCompleted: number;
  score: number | null;
  scoreParts: Record<string, number>;
  hasData: boolean;
}

export function wellnessScore(day: Omit<DayMetrics, 'score' | 'scoreParts' | 'hasData'>, prefs: Preferences) {
  const hasData =
    day.waterMl > 0 || day.screenSeconds > 0 || day.sleepMinutes !== null || day.meals > 0 ||
    day.eyeCompleted + day.eyeSkipped > 0 || day.breaks > 0;
  if (!hasData) return { score: null, scoreParts: {}, hasData };

  const parts: [string, number, number][] = [
    ['hydration', 25, day.waterMl / day.waterTargetMl],
    ['meals', 15, day.meals / 3],
  ];
  if (day.sleepMinutes !== null) parts.push(['sleep', 25, day.sleepMinutes / (prefs.sleepTargetHours * 60)]);
  const eyeInterval = prefs.reminders!.eye!.intervalMinutes * 60;
  const eyeExpected = Math.max(Math.floor(day.screenSeconds / eyeInterval), day.eyeCompleted + day.eyeSkipped);
  if (eyeExpected) parts.push(['eyeCare', 15, day.eyeCompleted / eyeExpected]);
  const moveExpected = Math.max(Math.floor(day.screenSeconds / 3600), day.breaks ? 1 : 0);
  if (moveExpected) parts.push(['movement', 20, day.breaks / moveExpected]);

  const weight = parts.reduce((sum, p) => sum + p[1], 0);
  const scoreParts = Object.fromEntries(parts.map(([key, , value]) => [key, Math.round(Math.min(1, value) * 100)]));
  const score = Math.round((parts.reduce((sum, [, w, v]) => sum + w * Math.min(1, v), 0) / weight) * 100);
  return { score, scoreParts, hasData };
}

export async function dailyMetrics(userId: string, dates: string[], prefs: Preferences): Promise<DayMetrics[]> {
  const where = { userId: new mongoose.Types.ObjectId(userId), localDate: { $in: dates } };
  const [water, sessions, eyes, activity, sleep, meals, history] = await Promise.all([
    WaterLog.find(where).lean(),
    ScreenTimeSession.find(where).lean(),
    EyeCareLog.find(where).lean(),
    ActivityLog.find(where).lean(),
    SleepLog.find(where).lean(),
    MealLog.find(where).lean(),
    ReminderHistory.find(where).lean(),
  ]);
  const sum = <T>(rows: T[], value: (row: T) => number) => rows.reduce((total, row) => total + value(row), 0);

  return dates.map((date) => {
    const on = <T extends { localDate: string }>(rows: T[]) => rows.filter((r) => r.localDate === date);
    const daySessions = on(sessions);
    const bySource = (source: string) => sum(daySessions.filter((s) => s.source === source), sessionSeconds);
    const dayEyes = on(eyes);
    const acts = on(activity);
    // Idle gaps only count as a break from five minutes.
    const breaks = acts.filter((a) => BREAK_TYPES.includes(a.type) && (a.type !== 'idle' || a.durationMinutes >= 5));
    const daySleep = on(sleep);
    const dayHistory = on(history);
    const dayWater = on(water);
    const dayMeals = on(meals);
    const base = {
      date,
      waterMl: sum(dayWater, (w) => w.amountMl),
      waterTargetMl: prefs.waterTargetMl,
      // Desktop tracking and the manual timer can overlap, so take the larger rather than adding.
      screenSeconds: Math.max(bySource('desktop'), bySource('manual')),
      idleSeconds: sum(daySessions, (s) => s.idleSeconds),
      eyeCompleted: dayEyes.filter((e) => e.status === 'completed').length,
      eyeSkipped: dayEyes.filter((e) => e.status === 'skipped').length,
      breaks: breaks.length,
      breakMinutes: sum(breaks, (b) => b.durationMinutes),
      walkMinutes: sum(acts.filter((a) => a.type === 'walk' || a.type === 'exercise'), (a) => a.durationMinutes),
      steps: sum(acts, (a) => a.steps),
      sleepMinutes: daySleep.length ? sum(daySleep, (s) => s.durationMinutes) : null,
      meals: dayMeals.length,
      remindersTriggered: dayHistory.filter((h) => h.status === 'triggered').length,
      remindersCompleted: dayHistory.filter((h) => h.status === 'completed').length,
      habitsCompleted: 0,
    };
    base.habitsCompleted =
      dayWater.length + base.eyeCompleted + breaks.filter((b) => b.type !== 'idle').length + base.meals +
      (base.sleepMinutes !== null && base.sleepMinutes >= (prefs.sleepTargetHours - 1) * 60 ? 1 : 0);
    return { ...base, ...wellnessScore(base, prefs) };
  });
}

export const todayMetrics = async (userId: string, prefs: Preferences) =>
  (await dailyMetrics(userId, [localDate(new Date(), prefs.timezone)], prefs))[0]!;

/**
 * Seconds of continuous computer work since the last break, or null when no work is being tracked.
 * This is an estimate from tracked screen time; posture is not detected.
 */
export async function currentStretch(userId: string): Promise<number | null> {
  const now = Date.now();
  const session =
    (await ScreenTimeSession.findOne({ userId, source: 'desktop', endedAt: { $gte: new Date(now - 6 * 60_000) } })
      .sort({ startedAt: -1 }).lean()) ??
    (await ScreenTimeSession.findOne({ userId, source: 'manual', endedAt: null }).sort({ startedAt: -1 }).lean());
  if (!session) return null;

  const lastBreak = await ActivityLog.findOne({
    userId, type: { $in: BREAK_TYPES }, at: { $gte: session.startedAt },
    $or: [{ type: { $ne: 'idle' } }, { durationMinutes: { $gte: 5 } }],
  }).sort({ at: -1 }).lean();
  const since = Math.max(session.startedAt.getTime(), lastBreak?.at.getTime() ?? 0);
  return Math.min(MAX_TIMER_SECONDS, Math.max(0, Math.round((now - since) / 1000)));
}
