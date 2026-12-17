'use client';

import { Eye } from 'lucide-react';
import { useState } from 'react';
import { TrendChart } from '@/components/charts';
import { useEyeBreak } from '@/components/eye-break';
import { Button } from '@/components/ui/button';
import { Field, Input, Toggle } from '@/components/ui/form';
import { Badge, Card, CardTitle, Empty, Load, PageHeader, Pager } from '@/components/ui/layout';
import { put } from '@/lib/api';
import { capitalise, dateTime, relative } from '@/lib/format';
import { useAction, useApi, useNow } from '@/lib/hooks';
import type { Page } from '@/lib/types';

interface Settings {
  enabled: boolean;
  intervalMinutes: number;
  durationSeconds: number;
  blinkReminder: boolean;
  nextBreakAt: string | null;
  lastBreakAt: string | null;
  todayCompleted: number;
  todaySkipped: number;
}
interface History extends Page<{ _id: string; status: 'completed' | 'skipped' | 'snoozed'; durationSeconds: number; at: string }> {
  series: { date: string; completed: number; skipped: number }[];
}

function SettingsForm({ settings }: { settings: Settings }) {
  const [interval, setIntervalValue] = useState(String(settings.intervalMinutes));
  const [seconds, setSeconds] = useState(String(settings.durationSeconds));
  const save = useAction<Record<string, unknown>>((body) => put('/eye-care/settings', body));
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ intervalMinutes: Number(interval), durationSeconds: Number(seconds) }); }}>
      <Toggle label="Eye break reminders" description="During your work hours" checked={settings.enabled} onChange={(enabled) => save.mutate({ enabled })} />
      <Toggle label="Blink reminder" description="Prompt you to blink during the break" checked={settings.blinkReminder} onChange={(blinkReminder) => save.mutate({ blinkReminder })} />
      <Field label="Remind every (minutes)"><Input type="number" required min={5} max={240} value={interval} onChange={(e) => setIntervalValue(e.target.value)} /></Field>
      <Field label="Break length (seconds)"><Input type="number" required min={10} max={300} value={seconds} onChange={(e) => setSeconds(e.target.value)} /></Field>
      <Button type="submit" className="w-full" loading={save.isPending}>Save settings</Button>
    </form>
  );
}

export default function EyeCarePage() {
  const [page, setPage] = useState(1);
  const now = useNow(15_000);
  const settings = useApi<Settings>('/eye-care/settings');
  const history = useApi<History>(`/eye-care/history?days=7&page=${page}&limit=10`);
  const start = useEyeBreak();

  return (
    <>
      <PageHeader title="Eye care" description="Every 20 minutes, look at something 20 feet (6 metres) away for 20 seconds." />
      <Load query={settings}>
        {(data) => (
          <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
            <Card className="flex flex-col items-center justify-center gap-4 py-10 text-center">
              <Eye className="size-12 text-indigo" aria-hidden />
              <h2 className="text-2xl font-semibold">
                {data.enabled && data.nextBreakAt && now ? `Next break ${relative(data.nextBreakAt, now)}` : 'Ready when you are'}
              </h2>
              <p className="max-w-md text-sm text-muted">
                {data.lastBreakAt && now ? `Last break ${relative(data.lastBreakAt, now)}. ` : ''}
                Today: {data.todayCompleted} completed, {data.todaySkipped} skipped.
              </p>
              <Button size="lg" onClick={start}>Start {data.durationSeconds}-second break</Button>
            </Card>
            <Card><CardTitle>Settings</CardTitle><SettingsForm settings={data} /></Card>
          </div>
        )}
      </Load>
      <Load query={history}>
        {(data) => (
          <div className="mt-4 grid gap-4 lg:grid-cols-2">
            <TrendChart title="Breaks this week" data={data.series} series={[{ key: 'completed', label: 'Completed', color: 1 }, { key: 'skipped', label: 'Skipped', color: 2 }]} />
            <Card>
              <CardTitle>Break history</CardTitle>
              {data.items.length === 0 ? <Empty icon={Eye} title="No breaks yet">Your first one takes 20 seconds.</Empty> : (
                <>
                  <ul className="divide-y divide-line">
                    {data.items.map((log) => (
                      <li key={log._id} className="flex items-center justify-between py-2 text-sm">
                        <Badge tone={log.status === 'completed' ? 'good' : log.status === 'snoozed' ? 'info' : 'warn'}>{capitalise(log.status)}</Badge>
                        <span className="text-muted">{dateTime(log.at)}</span>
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
    </>
  );
}
