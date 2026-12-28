'use client';

import { BellRing, Droplets, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TrendChart } from '@/components/charts';
import { WaterPresets } from '@/components/preset-editors';
import { Button } from '@/components/ui/button';
import { Field, Input, Toggle } from '@/components/ui/form';
import { Card, CardTitle, Empty, Load, PageHeader, Pager, Stat } from '@/components/ui/layout';
import { del, post, put } from '@/lib/api';
import { dateTime, relative, time } from '@/lib/format';
import { useAction, useApi, useNow, usePreferences } from '@/lib/hooks';
import type { Page } from '@/lib/types';

interface Log { _id: string; amountMl: number; loggedAt: string }
interface Today {
  totalMl: number;
  targetMl: number;
  remainingMl: number;
  percent: number;
  logs: Log[];
  reminder: { enabled: boolean; intervalMinutes: number; nextAt: string | null; id: string | null };
}
interface Summary { series: { date: string; totalMl: number; targetMl: number }[]; averageMl: number; goalMetDays: number }

/** A glass that fills with the day's intake. */
function Glass({ percent }: { percent: number }) {
  return (
    <div className="relative h-52 w-32 overflow-hidden rounded-t-xl rounded-b-[2.5rem] border-2 border-line bg-raised" aria-hidden>
      <div className="absolute inset-x-0 bottom-0 bg-[linear-gradient(180deg,#54c0ff,#3b5bf6)] transition-[height] duration-1000 ease-out" style={{ height: `${Math.min(100, percent)}%` }}>
        <div className="h-1.5 w-full bg-white/40" />
      </div>
      <span className="font-display absolute inset-0 grid place-items-center text-2xl font-semibold mix-blend-difference text-white">{percent}%</span>
    </div>
  );
}

function GoalForm({ today }: { today: Today }) {
  const [target, setTarget] = useState(String(today.targetMl));
  const [interval, setIntervalValue] = useState(String(today.reminder.intervalMinutes));
  const save = useAction<Record<string, unknown>>((body) => put('/water/goal', body));
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ dailyTargetMl: Number(target), reminderIntervalMinutes: Number(interval) }); }}>
      <Field label="Daily target (ml)"><Input type="number" required min={500} max={8000} step={50} value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
      <Field label="Remind every (minutes)" hint="Skipped when you have just had a drink or met your target">
        <Input type="number" required min={5} max={480} value={interval} onChange={(e) => setIntervalValue(e.target.value)} />
      </Field>
      <Toggle label="Water reminders" checked={today.reminder.enabled} onChange={(reminderEnabled) => save.mutate({ reminderEnabled })} />
      <Button type="submit" className="w-full" loading={save.isPending}>Save goal</Button>
    </form>
  );
}

export default function WaterPage() {
  const [days, setDays] = useState(7);
  const [page, setPage] = useState(1);
  const [custom, setCustom] = useState('');
  const { prefs } = usePreferences();
  const now = useNow(30_000);
  const today = useApi<Today>('/water/today');
  const summary = useApi<Summary>(`/water/summary?days=${days}`);
  const history = useApi<Page<Log>>(`/water/history?page=${page}&limit=10`);
  const add = useAction<number>((amountMl) => post('/water/log', { amountMl }), { onSuccess: () => setCustom('') });
  const remove = useAction<string>((id) => del(`/water/log/${id}`));
  const reminderAction = useAction<string>((path) => post(path, { minutes: 15 }));

  return (
    <>
      <PageHeader title="Water" description="Small, regular drinks are easier than catching up in the evening." />
      <Load query={today}>
        {(data) => (
          <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
            <Card className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
              <Glass percent={data.percent} />
              <div className="flex-1 text-center sm:text-left">
                <p className="text-lg">Your water intake is <strong className="font-display">{data.totalMl} ml</strong> out of <strong className="font-display">{data.targetMl} ml</strong>.</p>
                <p className="mt-1 text-sm text-muted">{data.remainingMl ? `${data.remainingMl} ml to go today.` : 'Goal reached. Well done.'}</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2 sm:justify-start">
                  {prefs?.quickWaterMl.map((amount) => (
                    <Button key={amount} variant="secondary" onClick={() => add.mutate(amount)} disabled={add.isPending}>+{amount} ml</Button>
                  ))}
                  {prefs && <WaterPresets amounts={prefs.quickWaterMl} />}
                </div>
                <form className="mt-3 flex justify-center gap-2 sm:justify-start" onSubmit={(e) => { e.preventDefault(); add.mutate(Number(custom)); }}>
                  <Input type="number" min={1} max={3000} required value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Custom ml" aria-label="Custom amount in millilitres" className="!w-40" />
                  <Button type="submit" loading={add.isPending}>Add</Button>
                </form>
                {data.reminder.enabled && data.reminder.nextAt && (
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-3 text-sm sm:justify-start">
                    <span className="flex items-center gap-2 text-muted"><BellRing className="size-4" aria-hidden />Next reminder {now && relative(data.reminder.nextAt, now)} ({time(data.reminder.nextAt)})</span>
                    <Button size="sm" variant="ghost" onClick={() => reminderAction.mutate(`/reminders/${data.reminder.id}/snooze`)}>Snooze 15 min</Button>
                    <Button size="sm" variant="ghost" onClick={() => reminderAction.mutate(`/reminders/${data.reminder.id}/dismiss`)}>Dismiss</Button>
                  </div>
                )}
              </div>
            </Card>
            <Card><CardTitle>Goal and reminders</CardTitle><GoalForm today={data} /></Card>
          </div>
        )}
      </Load>

      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">History</h2>
        <div className="flex gap-1" role="group" aria-label="Chart range">
          {[7, 30].map((n) => <Button key={n} size="sm" variant={days === n ? 'primary' : 'secondary'} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</Button>)}
        </div>
      </div>
      <Load query={summary}>
        {(data) => (
          <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
            <TrendChart title="Daily intake (ml)" data={data.series} series={[{ key: 'totalMl', label: 'Water', color: 1 }]}
              format={(v) => `${v} ml`} target={{ value: data.series.at(-1)!.targetMl, label: 'Target' }} />
            <div className="grid content-start gap-4">
              <Stat label="Average on days with entries" value={`${data.averageMl} ml`} />
              <Stat label="Days the goal was met" value={`${data.goalMetDays} of ${days}`} />
            </div>
          </div>
        )}
      </Load>

      <Card className="mt-4">
        <CardTitle icon={Droplets}>Entries</CardTitle>
        <Load query={history}>
          {(data) => data.items.length === 0 ? <Empty icon={Droplets} title="No entries yet">Add an amount above.</Empty> : (
            <>
              <ul className="divide-y divide-line">
                {data.items.map((log) => (
                  <li key={log._id} className="flex items-center justify-between py-2 text-sm">
                    <span className="font-semibold">{log.amountMl} ml</span>
                    <span className="ml-auto text-muted">{dateTime(log.loggedAt)}</span>
                    <Button variant="ghost" size="icon" className="ml-2" aria-label={`Remove ${log.amountMl} ml entry`} onClick={() => remove.mutate(log._id)}><Trash2 className="size-4" /></Button>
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
