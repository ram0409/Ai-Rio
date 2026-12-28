'use client';

import { Activity, Armchair, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TrendChart } from '@/components/charts';
import { ActivityPresets } from '@/components/preset-editors';
import { ReminderDialog } from '@/components/reminder-form';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Toggle } from '@/components/ui/form';
import { Card, CardTitle, Empty, Load, PageHeader, Pager, Stat } from '@/components/ui/layout';
import { del, post, put } from '@/lib/api';
import { dateTime, describeEvent, describeSchedule, duration } from '@/lib/format';
import { useAction, useApi, usePreferences } from '@/lib/hooks';
import type { Page, Reminder, TimelineItem } from '@/lib/types';

type Log = Omit<TimelineItem, 'kind'> & { type: string };
interface Today { breaks: number; breakMinutes: number; walkMinutes: number; steps: number; sittingSeconds: number | null; reminders: Reminder[] }
interface History extends Page<Log> { series: { date: string; breaks: number; walkMinutes: number; steps: number }[] }

export default function ActivityPage() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState('walk');
  const [amount, setAmount] = useState('');
  const [adding, setAdding] = useState(false);
  const { prefs } = usePreferences();
  const today = useApi<Today>('/activity/today', { refetchInterval: 60_000 });
  const history = useApi<History>(`/activity/history?days=7&page=${page}&limit=10`);
  const log = useAction<Record<string, unknown>>((body) => post('/activity/log', body), { onSuccess: () => setAmount('') });
  const rest = useAction<void>(() => post('/activity/break', { durationMinutes: prefs?.breakMinutes ?? 5 }));
  const remove = useAction<string>((id) => del(`/activity/log/${id}`));
  const toggle = useAction<{ id: string; enabled: boolean }>(({ id, enabled }) => put(`/reminders/${id}`, { enabled }));

  return (
    <>
      <PageHeader title="Posture and activity" description="HealthMate cannot see your posture or count your steps. Sitting time is estimated from tracked work, and activity is what you record." />
      <Load query={today}>
        {(data) => (
          <>
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="Sitting since last break" value={data.sittingSeconds === null ? '–' : duration(data.sittingSeconds)} hint={data.sittingSeconds === null ? 'No work session tracked' : 'Estimate'} />
              <Stat label="Breaks today" value={data.breaks} hint={`${data.breakMinutes} min`} />
              <Stat label="Walking and exercise" value={`${data.walkMinutes} min`} />
              <Stat label="Steps entered" value={data.steps.toLocaleString()} />
            </div>
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <Card>
                <CardTitle icon={Activity}>Record activity</CardTitle>
                <div className="flex flex-wrap gap-2">
                  {prefs?.quickActivities.map(({ label, ...body }, i) => <Button key={i} variant="secondary" disabled={log.isPending} onClick={() => log.mutate(body)}>{label}</Button>)}
                  <Button variant="secondary" loading={rest.isPending} onClick={() => rest.mutate()}><Armchair className="size-4" />I took a {prefs?.breakMinutes ?? 5} min break</Button>
                  {prefs && <ActivityPresets activities={prefs.quickActivities} breakMinutes={prefs.breakMinutes} />}
                </div>
                <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => {
                  e.preventDefault();
                  log.mutate(type === 'steps' ? { type, steps: Number(amount) } : { type, durationMinutes: Number(amount) });
                }}>
                  <Field label="Activity" className="min-w-32 flex-1">
                    <Select value={type} onChange={(e) => setType(e.target.value)}>
                      <option value="walk">Walk</option><option value="stretch">Stretch</option><option value="stand">Standing</option><option value="exercise">Exercise</option><option value="steps">Steps</option>
                    </Select>
                  </Field>
                  <Field label={type === 'steps' ? 'Step count' : 'Minutes'} className="w-32">
                    <Input type="number" required min={1} max={type === 'steps' ? 100000 : 600} value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </Field>
                  <Button type="submit" loading={log.isPending}>Save</Button>
                </form>
              </Card>
              <Card>
                <CardTitle action={<Button size="sm" variant="secondary" onClick={() => setAdding(true)}><Plus className="size-4" />Add schedule</Button>}>Break schedules</CardTitle>
                <ul className="divide-y divide-line">
                  {data.reminders.map((r) => (
                    <li key={r._id}>
                      <Toggle label={r.title} description={describeSchedule(r.schedule)} checked={r.enabled} onChange={(enabled) => toggle.mutate({ id: r._id, enabled })} />
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </>
        )}
      </Load>
      <Load query={history}>
        {(data) => (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <div className="grid content-start gap-4">
              <TrendChart title="Breaks per day" data={data.series} series={[{ key: 'breaks', label: 'Breaks', color: 3 }]} height={180} />
              <TrendChart title="Walking and exercise (min)" data={data.series} series={[{ key: 'walkMinutes', label: 'Minutes', color: 1 }]} height={180} />
            </div>
            <Card>
              <CardTitle>Activity history</CardTitle>
              {data.items.length === 0 ? <Empty icon={Activity} title="Nothing recorded yet" /> : (
                <>
                  <ul className="divide-y divide-line">
                    {data.items.map((item) => (
                      <li key={item._id} className="flex items-center gap-3 py-2 text-sm">
                        <span>{describeEvent({ ...item, kind: 'activity', activity: item.type })}</span>
                        <span className="ml-auto text-muted">{dateTime(item.at)}</span>
                        <Button variant="ghost" size="icon" aria-label="Remove entry" onClick={() => remove.mutate(item._id)}><Trash2 className="size-4" /></Button>
                      </li>
                    ))}
                  </ul>
                  <Pager page={data.page} pages={data.pages} onPage={setPage} />
                </>
              )}
            </Card>
          </div>
        )}
      </Load>
      <ReminderDialog open={adding} onClose={() => setAdding(false)} type="stretch" />
    </>
  );
}
