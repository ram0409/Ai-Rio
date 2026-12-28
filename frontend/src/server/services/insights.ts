/** Rule-based wellness reports. Every statement is computed from recorded data. */
import { DateTime } from 'luxon';
import { formatDuration, lastDates, localDate } from '../lib/time.js';
import { dailyMetrics, type DayMetrics } from './stats.js';
import type { Preferences } from '../models/index.js';

export interface Insight {
  category: 'water' | 'screen' | 'sleep' | 'breaks' | 'eyes' | 'meals' | 'habit';
  tone: 'good' | 'info' | 'attention';
  title: string;
  detail: string;
}

export interface Report {
  period: 'daily' | 'weekly';
  periodStart: string;
  periodEnd: string;
  score: number | null;
  metrics: Record<string, number | null>;
  insights: Insight[];
  days: DayMetrics[];
}

const average = (values: number[]) => (values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null);

function dailyInsights(day: DayMetrics, prefs: Preferences, isToday: boolean): Insight[] {
  const out: Insight[] = [];
  const add = (category: Insight['category'], tone: Insight['tone'], title: string, detail: string) =>
    out.push({ category, tone, title, detail });
  if (!day.hasData) {
    add('habit', 'info', 'Nothing recorded yet', 'Log a glass of water, a meal or your sleep to start your report.');
    return out;
  }

  const percent = Math.round((day.waterMl / day.waterTargetMl) * 100);
  if (percent >= 100) add('water', 'good', 'Water goal reached', `You drank ${day.waterMl} ml of your ${day.waterTargetMl} ml target.`);
  else add('water', percent < 50 ? 'attention' : 'info', `Hydration at ${percent}%`,
    `${day.waterTargetMl - day.waterMl} ml ${isToday ? 'left to reach' : 'short of'} your ${day.waterTargetMl} ml target.`);

  if (day.sleepMinutes !== null) {
    const short = day.sleepMinutes < (prefs.sleepTargetHours - 1) * 60;
    add('sleep', short ? 'attention' : 'good', short ? 'Short night' : 'Good rest',
      `You recorded ${formatDuration(day.sleepMinutes * 60)} of sleep against a ${prefs.sleepTargetHours} hour target.`);
  }

  const hours = day.screenSeconds / 3600;
  if (day.screenSeconds > 0) {
    add('screen', hours > 9 ? 'attention' : 'info', 'Screen time',
      `${formatDuration(day.screenSeconds)} at the computer${hours > 9 ? '. Consider finishing earlier.' : '.'}`);
  }
  if (hours >= 1) {
    const expected = Math.floor(hours);
    add('breaks', day.breaks >= expected ? 'good' : 'attention', day.breaks >= expected ? 'Breaks on track' : 'Move more often',
      `${day.breaks} movement break${day.breaks === 1 ? '' : 's'} during ${formatDuration(day.screenSeconds)}; about ${expected} would be ideal.`);
  }
  if (day.eyeCompleted + day.eyeSkipped > 0) {
    add('eyes', day.eyeCompleted >= day.eyeSkipped ? 'good' : 'attention', 'Eye breaks',
      `${day.eyeCompleted} completed and ${day.eyeSkipped} skipped.`);
  }
  if (day.meals) add('meals', day.meals >= 3 ? 'good' : 'info', 'Meals', `${day.meals} meal${day.meals === 1 ? '' : 's'} logged.`);
  return out;
}

function weeklyInsights(days: DayMetrics[], previous: DayMetrics[], prefs: Preferences): Insight[] {
  const active = days.filter((d) => d.hasData);
  const out: Insight[] = [];
  const add = (category: Insight['category'], tone: Insight['tone'], title: string, detail: string) =>
    out.push({ category, tone, title, detail });
  if (!active.length) {
    add('habit', 'info', 'No data this week', 'Start logging to see weekly trends.');
    return out;
  }

  const waterDays = active.filter((d) => d.waterMl >= d.waterTargetMl).length;
  add('water', waterDays >= active.length / 2 ? 'good' : 'attention', 'Hydration',
    `Goal reached on ${waterDays} of ${active.length} tracked days, averaging ${average(active.map((d) => d.waterMl))} ml.`);

  const sleeps = days.flatMap((d) => (d.sleepMinutes === null ? [] : [d.sleepMinutes]));
  if (sleeps.length) {
    const avg = average(sleeps)!;
    add('sleep', avg < (prefs.sleepTargetHours - 1) * 60 ? 'attention' : 'good', 'Sleep',
      `Average ${formatDuration(avg * 60)} over ${sleeps.length} recorded night${sleeps.length === 1 ? '' : 's'}.`);
  }

  const screen = active.filter((d) => d.screenSeconds > 0);
  if (screen.length) {
    const now = average(screen.map((d) => d.screenSeconds))!;
    const before = average(previous.filter((d) => d.screenSeconds > 0).map((d) => d.screenSeconds));
    const change = before ? Math.round(((now - before) / before) * 100) : null;
    add('screen', change !== null && change > 15 ? 'attention' : 'info', 'Screen time',
      `Average ${formatDuration(now)} per tracked day` +
      (change === null ? '.' : `, ${Math.abs(change)}% ${change >= 0 ? 'more' : 'less'} than the week before.`));
  }

  const done = active.reduce((n, d) => n + d.eyeCompleted, 0);
  const skipped = active.reduce((n, d) => n + d.eyeSkipped, 0);
  if (done + skipped) {
    const rate = Math.round((done / (done + skipped)) * 100);
    add('eyes', rate >= 70 ? 'good' : 'attention', 'Break compliance', `You completed ${rate}% of the eye breaks you responded to.`);
  }

  const best = active.reduce((a, b) => ((b.score ?? 0) > (a.score ?? 0) ? b : a));
  add('habit', 'good', 'Best day',
    `${DateTime.fromISO(best.date).toFormat('cccc, d LLL')} with a wellness score of ${best.score}.`);
  return out;
}

export async function buildReport(userId: string, period: 'daily' | 'weekly', prefs: Preferences, date?: string): Promise<Report> {
  const end = date ? DateTime.fromISO(date, { zone: prefs.timezone }).set({ hour: 12 }).toJSDate() : new Date();
  if (period === 'daily') {
    const dates = lastDates(1, prefs.timezone, end);
    const [day] = await dailyMetrics(userId, dates, prefs);
    const { score, scoreParts: _parts, hasData: _has, date: _date, ...metrics } = day!;
    return {
      period, periodStart: day!.date, periodEnd: day!.date, score, metrics,
      insights: dailyInsights(day!, prefs, day!.date === localDate(new Date(), prefs.timezone)), days: [day!],
    };
  }

  const all = await dailyMetrics(userId, lastDates(14, prefs.timezone, end), prefs);
  const days = all.slice(7);
  const active = days.filter((d) => d.hasData);
  const score = average(active.map((d) => d.score!));
  return {
    period,
    periodStart: days[0]!.date,
    periodEnd: days[6]!.date,
    score,
    metrics: {
      trackedDays: active.length,
      waterMl: average(active.map((d) => d.waterMl)),
      screenSeconds: average(active.filter((d) => d.screenSeconds > 0).map((d) => d.screenSeconds)),
      sleepMinutes: average(days.flatMap((d) => (d.sleepMinutes === null ? [] : [d.sleepMinutes]))),
      eyeCompleted: active.reduce((n, d) => n + d.eyeCompleted, 0),
      breaks: active.reduce((n, d) => n + d.breaks, 0),
      meals: active.reduce((n, d) => n + d.meals, 0),
      habitsCompleted: active.reduce((n, d) => n + d.habitsCompleted, 0),
    },
    insights: weeklyInsights(days, all.slice(0, 7), prefs),
    days,
  };
}
