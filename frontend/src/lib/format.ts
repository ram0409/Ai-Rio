import type { Schedule, TimelineItem } from './types';

export function duration(seconds: number) {
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export const time = (value: string | Date) => new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
export const dateTime = (value: string | Date) =>
  new Date(value).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** For "YYYY-MM-DD" calendar dates, without timezone shifts. */
export const calendarDate = (value: string, options: Intl.DateTimeFormatOptions = { weekday: 'short' }) =>
  new Date(`${value}T12:00:00`).toLocaleDateString([], options);

export function relative(value: string, now = new Date()) {
  const minutes = Math.round((new Date(value).getTime() - now.getTime()) / 60_000);
  if (Math.abs(minutes) < 1) return 'now';
  const text = duration(Math.abs(minutes) * 60);
  return minutes > 0 ? `in ${text}` : `${text} ago`;
}

export const clock = (hhmm: string) => time(new Date(`2000-01-01T${hhmm}:00`));

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function describeSchedule(s: Schedule) {
  if (s.kind === 'interval') {
    const window = s.windowStart && s.windowEnd ? `, ${clock(s.windowStart)} to ${clock(s.windowEnd)}` : '';
    return `Every ${s.intervalMinutes} min${window}`;
  }
  if (s.kind === 'daily') return `Daily at ${clock(s.time!)}`;
  if (s.kind === 'weekly') return `${s.days!.map((d) => WEEKDAYS[d - 1]).join(', ')} at ${clock(s.time!)}`;
  return `Once, ${calendarDate(s.date!, { day: 'numeric', month: 'short' })} at ${clock(s.time!)}`;
}

export const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function describeEvent(item: TimelineItem): string {
  switch (item.kind) {
    case 'water':
      return `Drank ${item.amountMl} ml of water`;
    case 'eye':
      return `Eye break ${item.status}`;
    case 'activity':
      if (item.activity === 'steps') return `${item.steps} steps`;
      return `${capitalise(item.activity!)}, ${item.durationMinutes} min`;
    case 'sleep':
      return `Slept ${duration(item.durationMinutes! * 60)}`;
    case 'meal':
      return `${capitalise(item.mealType!)}${item.description ? `: ${item.description}` : ''}`;
    case 'reminder':
      return `${item.title}: ${item.status}`;
  }
}

/** Value for <input type="datetime-local"> in the browser's timezone. */
export function localInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
