/** Pure schedule arithmetic. Days are ISO weekdays: 1 = Monday ... 7 = Sunday. */
import { DateTime } from 'luxon';
import { inWindow, inZone, toMinutes } from '../../lib/time.js';

export interface Schedule {
  kind: 'once' | 'daily' | 'weekly' | 'interval';
  time?: string | null;
  date?: string | null;
  days?: number[] | null;
  intervalMinutes?: number | null;
  windowStart?: string | null;
  windowEnd?: string | null;
}

export interface QuietHours {
  enabled: boolean;
  start: string;
  end: string;
}

const atTime = (day: DateTime, hhmm: string) => {
  const [hour, minute] = hhmm.split(':').map(Number);
  return day.set({ hour, minute, second: 0, millisecond: 0 });
};

export function nextOccurrence(schedule: Schedule, after: Date, tz: string): Date | null {
  const from = inZone(after, tz);
  const allowedDay = (weekday: number) => !schedule.days?.length || schedule.days.includes(weekday);

  if (schedule.kind === 'once') {
    const at = DateTime.fromISO(`${schedule.date}T${schedule.time}`, { zone: tz });
    return at.isValid && at > from ? at.toJSDate() : null;
  }

  if (schedule.kind === 'daily' || schedule.kind === 'weekly') {
    for (let i = 0; i <= 7; i++) {
      const at = atTime(from.startOf('day').plus({ days: i }), schedule.time!);
      if (at > from && allowedDay(at.weekday)) return at.toJSDate();
    }
    return null;
  }

  const step = { minutes: schedule.intervalMinutes! };
  const start = schedule.windowStart || '00:00';
  const end = schedule.windowEnd || '00:00';
  const overnight = toMinutes(start) > toMinutes(end);
  const allowed = (at: DateTime) => {
    const minute = at.hour * 60 + at.minute;
    if (!inWindow(minute, start, end)) return false;
    // In an overnight window the early-morning part belongs to the previous day.
    return allowedDay(overnight && minute < toMinutes(end) ? at.minus({ days: 1 }).weekday : at.weekday);
  };

  const candidate = from.plus(step);
  if (allowed(candidate)) return candidate.toJSDate();
  for (let i = 0; i <= 8; i++) {
    const opening = atTime(from.startOf('day').plus({ days: i }), start);
    if (opening <= from || !allowedDay(opening.weekday)) continue;
    const first = opening.plus(step);
    return (allowed(first) ? first : opening).toJSDate();
  }
  return null;
}

export function isQuiet(at: Date, quiet: QuietHours | null | undefined, tz: string): boolean {
  if (!quiet?.enabled || quiet.start === quiet.end) return false;
  const local = inZone(at, tz);
  return inWindow(local.hour * 60 + local.minute, quiet.start, quiet.end);
}

export function quietEnd(at: Date, quiet: QuietHours, tz: string): Date {
  const local = inZone(at, tz);
  const today = atTime(local, quiet.end);
  return (today > local ? today : today.plus({ days: 1 })).toJSDate();
}
