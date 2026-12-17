'use client';

import { Coffee, Monitor, Play, Square } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { RankedBars, TrendChart } from '@/components/charts';
import { Button } from '@/components/ui/button';
import { Badge, Card, CardTitle, Empty, Load, PageHeader, Pager, Stat } from '@/components/ui/layout';
import { post } from '@/lib/api';
import { capitalise, dateTime, duration, time } from '@/lib/format';
import { useAction, useApi, useNow } from '@/lib/hooks';
import type { Page, TimelineItem } from '@/lib/types';

interface Today {
  totalSeconds: number;
  activeSeconds: number;
  idleSeconds: number;
  breakCount: number;
  breakMinutes: number;
  currentStretchSeconds: number | null;
  timerStartedAt: string | null;
  desktopConnected: boolean;
  trackingConsent: boolean;
  breaks: (TimelineItem & { type: string })[];
}
interface Session { _id: string; source: string; startedAt: string; endedAt: string | null; activeSeconds: number }
interface History {
  series: { date: string; activeSeconds: number; idleSeconds: number; breaks: number; breakMinutes: number }[];
  sessions: Page<Session>;
}
interface Usage { apps: { appName: string; category: string; seconds: number }[]; categories: { category: string; seconds: number }[] }

export default function ScreenTimePage() {
  const [days, setDays] = useState(7);
  const [page, setPage] = useState(1);
  const now = useNow(1000);
  const today = useApi<Today>('/screen-time/today', { refetchInterval: 60_000 });
  const history = useApi<History>(`/screen-time/history?days=${days}&page=${page}&limit=10`);
  const usage = useApi<Usage>(`/screen-time/app-usage?days=${days}`);
  const timer = useAction<'start' | 'stop'>((action) => post(`/screen-time/timer/${action}`));

  const elapsed = today.data?.timerStartedAt && now ? Math.max(0, Math.floor((now.getTime() - new Date(today.data.timerStartedAt).getTime()) / 1000)) : 0;
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <>
      <PageHeader title="Screen time" description="Time at your computer, breaks, and where it goes. Keystrokes, window titles and screenshots are never collected." />
      <Load query={today}>
        {(data) => (
          <>
            <div className="grid gap-4 lg:grid-cols-2">
              <Card className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-base font-semibold">Work timer</h2>
                  <p className="text-sm text-muted">{data.timerStartedAt ? `Running since ${time(data.timerStartedAt)}` : 'Start it when you sit down to work.'}</p>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-display text-3xl font-semibold tabular-nums">{pad(Math.floor(elapsed / 3600))}:{pad(Math.floor(elapsed / 60) % 60)}:{pad(elapsed % 60)}</span>
                  {data.timerStartedAt
                    ? <Button variant="danger" loading={timer.isPending} onClick={() => timer.mutate('stop')}><Square className="size-4" />Stop</Button>
                    : <Button loading={timer.isPending} onClick={() => timer.mutate('start')}><Play className="size-4" />Start</Button>}
                </div>
              </Card>
              <Card>
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold">Desktop monitoring</h2>
                  {data.desktopConnected ? <Badge tone="good">Receiving data</Badge> : <Badge tone={data.trackingConsent ? 'warn' : 'neutral'}>{data.trackingConsent ? 'Waiting for desktop app' : 'Off'}</Badge>}
                </div>
                <p className="mt-2 text-sm text-muted">
                  {data.trackingConsent
                    ? 'The HealthMate desktop app records active time, idle time and, if you allow it, application names.'
                    : 'Automatic tracking is off until you give permission.'}{' '}
                  <Link className="font-semibold text-electric" href="/settings?tab=privacy">Privacy settings</Link>
                </p>
              </Card>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
              <Stat label="Active time today" value={duration(data.activeSeconds)} />
              <Stat label="Total at computer" value={duration(data.totalSeconds)} hint={`${duration(data.idleSeconds)} idle`} />
              <Stat label="Breaks today" value={data.breakCount} hint={`${data.breakMinutes} min in total`} />
              <Stat label="Since last break" value={data.currentStretchSeconds === null ? '–' : duration(data.currentStretchSeconds)} hint={data.currentStretchSeconds === null ? 'Not tracking now' : 'Current work stretch'} />
            </div>
          </>
        )}
      </Load>

      <div className="mt-6 mb-3 flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">Trends</h2>
        <div className="flex gap-1" role="group" aria-label="Range">
          {[7, 30].map((n) => <Button key={n} size="sm" variant={days === n ? 'primary' : 'secondary'} aria-pressed={days === n} onClick={() => setDays(n)}>{n} days</Button>)}
        </div>
      </div>
      <Load query={history}>
        {(data) => (
          <div className="grid gap-4 lg:grid-cols-2">
            <TrendChart title="Daily working hours" data={data.series} series={[{ key: 'activeSeconds', label: 'Active', color: 1 }]} scale={3600} format={duration} />
            <TrendChart title="Active and idle hours" data={data.series} type="line" scale={3600} format={duration}
              series={[{ key: 'activeSeconds', label: 'Active', color: 1 }, { key: 'idleSeconds', label: 'Idle', color: 2 }]} />
            <TrendChart title="Breaks per day" data={data.series} series={[{ key: 'breaks', label: 'Breaks', color: 3 }]} />
            <Card>
              <CardTitle icon={Monitor}>Time by application</CardTitle>
              <Load query={usage}>
                {(u) => u.apps.length === 0 ? (
                  <Empty icon={Monitor} title="No application data">Allow application tracking and run the desktop app to see this.</Empty>
                ) : (
                  <>
                    <div className="mb-4 flex flex-wrap gap-2">
                      {u.categories.map((c) => <Badge key={c.category}>{capitalise(c.category)} {duration(c.seconds)}</Badge>)}
                    </div>
                    <div className="max-h-56 overflow-y-auto pr-1">
                      <RankedBars format={duration} rows={u.apps.map((a) => ({ label: a.appName, note: a.category, value: a.seconds }))} />
                    </div>
                  </>
                )}
              </Load>
            </Card>
          </div>
        )}
      </Load>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle icon={Coffee}>Today’s breaks</CardTitle>
          {today.data?.breaks.length ? (
            <ul className="divide-y divide-line">
              {today.data.breaks.map((b) => (
                <li key={b._id} className="flex justify-between py-2 text-sm">
                  <span>{b.type === 'idle' ? 'Away from computer' : capitalise(b.type)}, {b.durationMinutes} min</span>
                  <span className="text-muted">{time(b.at)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty icon={Coffee} title="No breaks recorded today" />}
        </Card>
        <Card>
          <CardTitle icon={Monitor}>Sessions</CardTitle>
          <Load query={history}>
            {({ sessions }) => sessions.items.length === 0 ? <Empty icon={Monitor} title="No sessions yet">Start the work timer to create one.</Empty> : (
              <>
                <ul className="divide-y divide-line">
                  {sessions.items.map((s) => (
                    <li key={s._id} className="flex justify-between gap-3 py-2 text-sm">
                      <span>{dateTime(s.startedAt)}{s.endedAt ? ` to ${time(s.endedAt)}` : ', running'}</span>
                      <span className="text-muted">{s.source === 'manual' ? 'Timer' : 'Desktop'}{s.endedAt ? `, ${duration(s.activeSeconds)}` : ''}</span>
                    </li>
                  ))}
                </ul>
                <Pager page={sessions.page} pages={sessions.pages} onPage={setPage} />
              </>
            )}
          </Load>
        </Card>
      </div>
    </>
  );
}
