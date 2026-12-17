'use client';

import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { ScoreRing, TrendChart } from '@/components/charts';
import { InsightList } from '@/components/insight-list';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Load, PageHeader, Stat } from '@/components/ui/layout';
import { post } from '@/lib/api';
import { calendarDate, dateTime, duration } from '@/lib/format';
import { useAction, useApi } from '@/lib/hooks';
import type { Report } from '@/lib/types';

export default function InsightsPage() {
  const [period, setPeriod] = useState<'daily' | 'weekly'>('daily');
  const query = useApi<Report>(`/insights/${period}`);
  const generate = useAction<void>(() => post('/insights/generate', { period, useAi: true }));

  return (
    <>
      <PageHeader title="Insights" description="Built only from what has been recorded. This is wellness guidance, not a medical assessment.">
        <div className="flex gap-1" role="group" aria-label="Report period">
          {(['daily', 'weekly'] as const).map((p) => (
            <Button key={p} size="sm" variant={period === p ? 'primary' : 'secondary'} aria-pressed={period === p} onClick={() => setPeriod(p)}>{p === 'daily' ? 'Today' : 'This week'}</Button>
          ))}
        </div>
      </PageHeader>
      <Load query={query}>
        {(report) => {
          const m = report.metrics;
          const weekly = period === 'weekly';
          return (
            <>
              <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
                <Card className="flex flex-col items-center gap-3 text-center">
                  <h2 className="text-base font-semibold">{weekly ? 'Average score' : 'Today’s score'}</h2>
                  <ScoreRing score={report.score} size={150} />
                  <p className="text-sm text-muted">
                    {weekly ? `${calendarDate(report.periodStart, { day: 'numeric', month: 'short' })} to ${calendarDate(report.periodEnd, { day: 'numeric', month: 'short' })}` : calendarDate(report.periodStart, { weekday: 'long', day: 'numeric', month: 'long' })}
                  </p>
                </Card>
                <Card>
                  <CardTitle icon={Sparkles} action={<Button size="sm" loading={generate.isPending} onClick={() => generate.mutate()}>Write AI summary</Button>}>Summary</CardTitle>
                  {generate.isPending ? (
                    <p className="animate-pulse text-sm text-muted">The model is writing. On a CPU this can take a minute or two.</p>
                  ) : report.narrative ? (
                    <>
                      <p className="max-w-[70ch]">{report.narrative}</p>
                      {report.generatedAt && <p className="mt-2 text-xs text-muted">Written {dateTime(report.generatedAt)} and checked against your numbers.</p>}
                    </>
                  ) : (
                    <p className="text-sm text-muted">Ask for a short written summary, or read the findings below.</p>
                  )}
                  <div className="mt-5 border-t border-line pt-4"><InsightList items={report.insights} /></div>
                </Card>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat label={weekly ? 'Average water' : 'Water'} value={m.waterMl == null ? '–' : `${m.waterMl} ml`} />
                <Stat label={weekly ? 'Average screen time' : 'Screen time'} value={m.screenSeconds ? duration(m.screenSeconds) : '–'} />
                <Stat label={weekly ? 'Average sleep' : 'Sleep'} value={m.sleepMinutes == null ? '–' : duration(m.sleepMinutes * 60)} />
                <Stat label="Healthy habits" value={m.habitsCompleted ?? 0} hint={`${m.eyeCompleted ?? 0} eye breaks, ${m.breaks ?? 0} movement breaks`} />
              </div>
              {weekly && (
                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <TrendChart title="Wellness score" data={report.days as never} type="line" series={[{ key: 'score', label: 'Score', color: 3 }]} />
                  <TrendChart title="Water (ml)" data={report.days as never} series={[{ key: 'waterMl', label: 'Water', color: 1 }]} format={(v) => `${v} ml`} />
                  <TrendChart title="Sleep (hours)" data={report.days as never} series={[{ key: 'sleepMinutes', label: 'Sleep', color: 3 }]} scale={60} format={(v) => duration(v * 60)} />
                  <TrendChart title="Break compliance" data={report.days as never}
                    series={[{ key: 'eyeCompleted', label: 'Eye breaks done', color: 1 }, { key: 'eyeSkipped', label: 'Skipped', color: 2 }]} />
                </div>
              )}
            </>
          );
        }}
      </Load>
    </>
  );
}
