import { DateTime, IANAZone } from 'luxon';

export const isValidTimezone = (tz: string) => IANAZone.isValidZone(tz);

export const inZone = (date: Date, tz: string) => DateTime.fromJSDate(date).setZone(tz);

export const localDate = (date: Date, tz: string) => inZone(date, tz).toISODate()!;

/** The last `count` calendar dates in the user's timezone, oldest first, ending today. */
export function lastDates(count: number, tz: string, end = new Date()): string[] {
  const today = inZone(end, tz).startOf('day');
  return Array.from({ length: count }, (_, i) => today.minus({ days: count - 1 - i }).toISODate()!);
}

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h! * 60 + m!;
};

/** True when a time of day falls inside [start, end). Windows may cross midnight. */
export function inWindow(minuteOfDay: number, start: string, end: string): boolean {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (s === e) return true;
  return s < e ? minuteOfDay >= s && minuteOfDay < e : minuteOfDay >= s || minuteOfDay < e;
}

export function formatDuration(totalSeconds: number, lang: 'en' | 'ta' = 'en'): string {
  const minutes = Math.round(totalSeconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (lang === 'ta') return h ? `${h} மணி ${m} நிமிடம்` : `${m} நிமிடம்`;
  const hours = `${h} hour${h === 1 ? '' : 's'}`;
  const mins = `${m} minute${m === 1 ? '' : 's'}`;
  if (!h) return mins;
  return m ? `${hours} ${mins}` : hours;
}
