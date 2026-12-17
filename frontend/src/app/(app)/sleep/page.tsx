'use client';

import { Moon, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { TrendChart } from '@/components/charts';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Toggle } from '@/components/ui/form';
import { Card, CardTitle, Empty, Load, PageHeader, Pager, Stat } from '@/components/ui/layout';
import { del, post } from '@/lib/api';
import { calendarDate, clock, dateTime, duration, localInput, time } from '@/lib/format';
import { useAction, useApi, usePreferences } from '@/lib/hooks';
import type { Page } from '@/lib/types';

interface Log { _id: string; sleepAt: string; wakeAt: string; durationMinutes: number; quality?: number; localDate: string }
interface Today { logs: Log[]; totalMinutes: number; targetHours: number }
interface Summary {
  series: { date: string; minutes: number | null }[];
  targetMinutes: number;
  averageMinutes: number | null;
  nightsRecorded: number;
  nightsOnTarget: number;
  averageBedtime: string | null;
  averageWakeTime: string | null;
}

function LogForm() {
  const [form, setForm] = useState({ sleepAt: '', wakeAt: '', quality: '' });
  const save = useAction<Record<string, unknown>>((body) => post('/sleep/log', body));

  useEffect(() => {
    // Default to last night; set after mount so server and client markup match.
    const wake = new Date();
    wake.setHours(7, 0, 0, 0);
    if (wake > new Date()) wake.setTime(Date.now());
    const slept = new Date(wake);
    slept.setDate(slept.getDate() - (wake.getHours() >= 12 ? 0 : 1));
    slept.setHours(23, 0, 0, 0);
    if (slept >= wake) slept.setTime(wake.getTime() - 8 * 3_600_000);
    setForm((f) => ({ ...f, sleepAt: localInput(slept), wakeAt: localInput(wake) }));
  }, []);

  return (
    <form className="space-y-3" onSubmit={(e) => {
      e.preventDefault();
      const sleepAt = new Date(form.sleepAt);
      const wakeAt = new Date(form.wakeAt);
      if (wakeAt <= sleepAt) return void toast.error('Wake time must be after sleep time');
      save.mutate({ sleepAt, wakeAt, ...(form.quality && { quality: Number(form.quality) }) });
    }}>
      <Field label="Fell asleep"><Input type="datetime-local" required value={form.sleepAt} onChange={(e) => setForm({ ...form, sleepAt: e.target.value })} /></Field>
      <Field label="Woke up"><Input type="datetime-local" required value={form.wakeAt} max={localInput(new Date())} onChange={(e) => setForm({ ...form, wakeAt: e.target.value })} /></Field>
      <Field label="How did you sleep? (optional)">
        <Select value={form.quality} onChange={(e) => setForm({ ...form, quality: e.target.value })}>
          <option value="">Not rated</option><option value="5">Very well</option><option value="4">Well</option><option value="3">Okay</option><option value="2">Poorly</option><option value="1">Very poorly</option>
        </Select>
      </Field>
      <Button type="submit" className="w-full" loading={save.isPending}>Save sleep</Button>
    </form>
  );
}

function ScheduleForm() {
  const { prefs, update } = usePreferences();
  if (!prefs) return null;
  const save = (patch: Record<string, unknown>) => update.mutate(patch);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bedtime"><Input type="time" key={prefs.sleepTime} defaultValue={prefs.sleepTime} onBlur={(e) => e.target.value && e.target.value !== prefs.sleepTime && save({ sleepTime: e.target.value })} /></Field>
        <Field label="Wake up"><Input type="time" key={prefs.wakeTime} defaultValue={prefs.wakeTime} onBlur={(e) => e.target.value && e.target.value !== prefs.wakeTime && save({ wakeTime: e.target.value })} /></Field>
      </div>
      <Field label="Sleep target (hours)">
        <Input type="number" min={4} max={12} step={0.5} key={prefs.sleepTargetHours} defaultValue={prefs.sleepTargetHours}
          onBlur={(e) => { const hours = Number(e.target.value); if (hours >= 4 && hours <= 12 && hours !== prefs.sleepTargetHours) save({ sleepTargetHours: hours }); }} />
      </Field>
      <Toggle label="Wind-down reminder" description="30 minutes before bedtime" checked={prefs.reminders.sleep.enabled} onChange={(enabled) => save({ reminders: { sleep: { enabled } } })} />
    </div>
  );
}

export default function SleepPage() {
  const [days, setDays] = useState(7);
  const [page, setPage] = useState(1);
  const today = useApi<Today>('/sleep/today');
  const summary = useApi<Summary>(`/sleep/summary?days=${days}`);
  const history = useApi<Page<Log>>(`/sleep/history?page=${page}&limit=10`);
  const remove = useAction<string>((id) => del(`/sleep/log/${id}`));

  return (
    <>
      <PageHeader title="Sleep" description="Enter when you slept and woke to see how your nights compare." />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardTitle icon={Moon}>Last night</CardTitle>
          <Load query={today}>
            {(data) => data.logs.length === 0 ? <Empty icon={Moon} title="Not logged yet">Add it with the form beside this card.</Empty> : (
              <div className="text-center">
                <p className="font-display text-4xl font-semibold">{duration(data.totalMinutes * 60)}</p>
                <p className="mt-1 text-sm text-muted">Target {data.targetHours}h</p>
                {data.logs.map((l) => <p key={l._id} className="mt-2 text-sm">{time(l.sleepAt)} to {time(l.wakeAt)}</p>)}
              </div>
            )}
          </Load>
        </Card>
        <Card><CardTitle>Log sleep</CardTitle><LogForm /></Card>
        <Card><CardTitle>Schedule</CardTitle><ScheduleForm /></Card>
      </div>

      <div className="mt-6 mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Analytics</h2>
        <div className="flex gap-1" role="group" aria-label="Range">
          {[7, 30].map((n) => <Button key={n} size="sm" variant={days === n ? 'primary' : 'secondary'} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</Button>)}
        </div>
      </div>
      <Load query={summary}>
        {(data) => (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="Average sleep" value={data.averageMinutes === null ? '–' : duration(data.averageMinutes * 60)} hint={`${data.nightsRecorded} nights recorded`} />
              <Stat label="Nights on target" value={data.nightsOnTarget} />
              <Stat label="Average bedtime" value={data.averageBedtime ? clock(data.averageBedtime) : '–'} />
              <Stat label="Average wake-up" value={data.averageWakeTime ? clock(data.averageWakeTime) : '–'} />
            </div>
            <div className="mt-4">
              <TrendChart title="Hours slept" data={data.series} series={[{ key: 'minutes', label: 'Sleep', color: 3 }]} scale={60}
                format={(v) => duration(v * 60)} target={{ value: data.targetMinutes, label: 'Target' }} />
            </div>
          </>
        )}
      </Load>

      <Card className="mt-4">
        <CardTitle>Sleep history</CardTitle>
        <Load query={history}>
          {(data) => data.items.length === 0 ? <Empty icon={Moon} title="No nights recorded yet" /> : (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((l) => (
                  <li key={l._id} className="flex flex-wrap items-center gap-x-4 py-2 text-sm">
                    <span className="w-28 font-semibold">{calendarDate(l.localDate, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                    <span>{duration(l.durationMinutes * 60)}</span>
                    <span className="text-muted">{dateTime(l.sleepAt)} to {time(l.wakeAt)}</span>
                    <Button variant="ghost" size="icon" className="ml-auto" aria-label="Remove entry" onClick={() => remove.mutate(l._id)}><Trash2 className="size-4" /></Button>
                  </li>
                ))}
              </ul>
              <Pager page={data.page} pages={data.pages} onPage={setPage} />
            </>
          )}
        </Load>
      </Card>
    </>
  );
}
