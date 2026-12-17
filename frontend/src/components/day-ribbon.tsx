'use client';

/** Today from waking to bedtime: what you actually did, placed where it happened. */
import { useApi, useNow, usePreferences } from '@/lib/hooks';
import { clock, describeEvent, time } from '@/lib/format';
import type { Page, TimelineItem } from '@/lib/types';
import { Card } from './ui/layout';

const LANES = [
  { kind: 'water', label: 'Water', colour: 'var(--series-1)' },
  { kind: 'meal', label: 'Meals', colour: 'var(--series-2)' },
  { kind: 'activity', label: 'Moved', colour: 'var(--series-3)' },
  { kind: 'eye', label: 'Eyes', colour: 'var(--purple)' },
] as const;

const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes();

export function DayRibbon({ date }: { date: string }) {
  const { prefs } = usePreferences();
  const events = useApi<Page<TimelineItem>>(`/history?from=${date}&to=${date}&limit=100`);
  const now = useNow(60_000);
  if (!prefs) return null;

  const wake = minutes(prefs.wakeTime);
  let sleep = minutes(prefs.sleepTime);
  if (sleep <= wake) sleep += 1440;
  const place = (m: number) => `${Math.max(0, Math.min(100, (((m < wake - 120 ? m + 1440 : m) - wake) / (sleep - wake)) * 100))}%`;
  const items = events.data?.items ?? [];
  const work = { left: place(minutes(prefs.workStart)), right: place(minutes(prefs.workEnd)) };

  return (
    <Card className="flex h-full flex-col">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-semibold">Your day so far</h2>
        <p className="text-xs text-muted">Shaded band: work hours, {clock(prefs.workStart)} to {clock(prefs.workEnd)}</p>
      </div>
      <div className="grid flex-1 grid-cols-[3.5rem_1fr] grid-rows-[1fr_auto] gap-x-3">
        <div className="flex flex-col justify-around gap-2 text-xs text-muted">
          {LANES.map((lane) => <p key={lane.kind} className="flex h-6 items-center">{lane.label}</p>)}
        </div>
        <div className="relative flex flex-col justify-around gap-2">
          <div aria-hidden className="absolute inset-y-0 rounded-lg bg-indigo/10"
            style={{ left: work.left, width: `calc(${work.right} - ${work.left})` }} />
          {LANES.map((lane) => (
            <div key={lane.kind} className="relative h-6">
              <div aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-line" />
              {items.filter((e) => e.kind === lane.kind && e.status !== 'skipped' && e.status !== 'snoozed').map((event) => (
                <span key={event._id} tabIndex={0} title={`${time(event.at)}: ${describeEvent(event)}`}
                  aria-label={`${time(event.at)}: ${describeEvent(event)}`}
                  className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-solid"
                  style={{ left: place(minuteOfDay(new Date(event.at))), background: lane.colour }} />
              ))}
            </div>
          ))}
          {now && (
            <div aria-hidden className="absolute -inset-y-1 w-0.5 rounded bg-electric shadow-[0_0_10px_var(--electric)]"
              style={{ left: place(minuteOfDay(now)) }} />
          )}
        </div>
        <span />
        <div className="mt-2 flex justify-between text-xs text-muted">
          <span>{clock(prefs.wakeTime)}</span>
          <span>{clock(prefs.sleepTime)}</span>
        </div>
      </div>
    </Card>
  );
}
