'use client';

import { Activity, Armchair, BellRing, CheckCircle2, Droplets, Eye, History, Lightbulb, Mic, Monitor, Moon, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { ScoreRing, TrendChart } from '@/components/charts';
import { DayRibbon } from '@/components/day-ribbon';
import { useEyeBreak } from '@/components/eye-break';
import { InsightList } from '@/components/insight-list';
import { Button } from '@/components/ui/button';
import { Card, CardTitle, Empty, Load, PageHeader, Progress } from '@/components/ui/layout';
import { post } from '@/lib/api';
import { capitalise, describeEvent, duration, relative, time } from '@/lib/format';
import { useAction, useApi, useNow } from '@/lib/hooks';
import type { Dashboard } from '@/lib/types';

function Metric({ icon: Icon, label, value, detail, href, children }: {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
  detail: React.ReactNode;
  href: string;
  children?: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col p-4">
      <Link href={href} className="flex items-center gap-2 text-sm font-semibold text-muted hover:text-ink">
        <Icon className="size-4 text-indigo" aria-hidden />{label}
      </Link>
      <p className="font-display mt-2 text-2xl font-semibold">{value}</p>
      <p className="text-xs text-muted">{detail}</p>
      {children && <div className="mt-auto pt-3">{children}</div>}
    </Card>
  );
}

export default function DashboardPage() {
  const query = useApi<Dashboard>('/dashboard', { refetchInterval: 60_000 });
  const now = useNow(30_000);
  const startEyeBreak = useEyeBreak();
  const addWater = useAction<number>((amountMl) => post('/water/log', { amountMl }));
  const takeBreak = useAction<void>(() => post('/activity/break', { durationMinutes: 5 }));

  return (
    <Load query={query}>
      {(data) => {
        const { today } = data;
        return (
          <>
            <PageHeader title={`${data.greeting}, ${data.firstName}`} description={
              today.habitsCompleted
                ? `You have completed ${today.habitsCompleted} healthy habit${today.habitsCompleted === 1 ? '' : 's'} today.`
                : 'A glass of water is an easy first habit for today.'
            }>
              <Button asChild variant="secondary"><Link href="/assistant"><Mic className="size-4" aria-hidden />Talk to your assistant</Link></Button>
            </PageHeader>

            <div className="grid gap-4 lg:grid-cols-[18rem_1fr]">
              <Card className="flex flex-col items-center gap-3 text-center">
                <h2 className="text-base font-semibold">Wellness score</h2>
                <ScoreRing score={today.score} size={150} />
                {today.score === null ? (
                  <p className="text-sm text-muted">Log something to get today’s score.</p>
                ) : (
                  <ul className="w-full space-y-2 text-left">
                    {Object.entries(today.scoreParts).map(([key, value]) => (
                      <li key={key}>
                        <div className="flex justify-between text-xs">
                          <span className="text-muted">{key === 'eyeCare' ? 'Eye care' : capitalise(key)}</span><span>{value}%</span>
                        </div>
                        <Progress value={value} label={key} />
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <DayRibbon date={today.date} />
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Metric icon={Droplets} label="Water" href="/water-tracker" value={`${today.waterMl} ml`} detail={`of ${today.waterTargetMl} ml`}>
                <Progress value={(today.waterMl / today.waterTargetMl) * 100} label="Water intake" />
                <Button size="sm" variant="secondary" className="mt-3 w-full" loading={addWater.isPending} onClick={() => addWater.mutate(250)}>Add 250 ml</Button>
              </Metric>
              <Metric icon={Monitor} label="Screen time" href="/screen-time" value={duration(today.screenSeconds)}
                detail={today.screenSeconds ? `${today.breaks} break${today.breaks === 1 ? '' : 's'} so far` : 'Start the timer or connect the desktop app'} />
              <Metric icon={Eye} label="Eye break" href="/eye-care"
                value={!data.eyeBreak.enabled ? 'Off' : data.eyeBreak.nextAt && now ? relative(data.eyeBreak.nextAt, now) : '–'}
                detail={`${today.eyeCompleted} completed today`}>
                <Button size="sm" variant="secondary" className="w-full" onClick={startEyeBreak}>Start 20-second break</Button>
              </Metric>
              <Metric icon={Armchair} label="Sitting" href="/activity"
                value={data.sittingSeconds === null ? '–' : duration(data.sittingSeconds)}
                detail={data.sittingSeconds === null ? 'No work session is being tracked' : 'Estimated time since your last break'}>
                <Button size="sm" variant="secondary" className="w-full" loading={takeBreak.isPending} onClick={() => takeBreak.mutate()}>I took a break</Button>
              </Metric>
              <Metric icon={Activity} label="Steps and activity" href="/activity" value={today.steps ? today.steps.toLocaleString() : '–'}
                detail={today.steps ? `${today.walkMinutes} min of walking or exercise` : `${today.walkMinutes} min walking. Add steps manually.`} />
              <Metric icon={Moon} label="Sleep" href="/sleep" value={today.sleepMinutes === null ? '–' : duration(today.sleepMinutes * 60)}
                detail={today.sleepMinutes === null ? 'Not logged yet' : `Target ${data.sleepTargetHours}h`} />
              <Metric icon={CheckCircle2} label="Healthy habits" href="/history" value={today.habitsCompleted} detail="Completed today" />
              <Metric icon={BellRing} label="Reminders done" href="/reminders" value={today.remindersCompleted} detail="Marked as done today" />
            </div>

            <div className="mt-4 grid gap-4 lg:grid-cols-3">
              <Card>
                <CardTitle icon={BellRing} action={<Link href="/reminders" className="text-sm font-semibold text-electric">Manage</Link>}>Upcoming reminders</CardTitle>
                {data.upcoming.length === 0 ? (
                  <Empty icon={BellRing} title="Nothing scheduled">Turn on a reminder to see it here.</Empty>
                ) : (
                  <ul className="divide-y divide-line">
                    {data.upcoming.map((r) => (
                      <li key={r._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <span className="truncate">{r.title}</span>
                        <span className="shrink-0 text-muted">{time(r.nextTriggerAt!)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card>
                <CardTitle icon={History} action={<Link href="/history" className="text-sm font-semibold text-electric">See all</Link>}>Recent activity</CardTitle>
                {data.recent.length === 0 ? (
                  <Empty icon={History} title="No activity yet">What you log appears here.</Empty>
                ) : (
                  <ul className="divide-y divide-line">
                    {data.recent.map((item) => (
                      <li key={item._id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                        <span className="truncate">{describeEvent(item)}</span>
                        <span className="shrink-0 text-muted">{now && relative(item.at, now)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card>
                <CardTitle icon={Lightbulb} action={<Link href="/insights" className="text-sm font-semibold text-electric">Reports</Link>}>Recommendations</CardTitle>
                <InsightList items={data.recommendations.slice(0, 4)} />
              </Card>
            </div>

            <h2 className="mt-8 mb-3 text-lg font-semibold">This week</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              <TrendChart title="Wellness score" data={data.week} type="line" series={[{ key: 'score', label: 'Score', color: 3 }]} height={190} />
              <TrendChart title="Water (ml)" data={data.week} series={[{ key: 'waterMl', label: 'Water', color: 1 }]} height={190}
                format={(v) => `${v} ml`} target={{ value: today.waterTargetMl, label: 'Target' }} />
              <TrendChart title="Screen time (hours)" data={data.week} series={[{ key: 'screenSeconds', label: 'Screen time', color: 3 }]}
                height={190} scale={3600} format={duration} />
              <TrendChart title="Sleep (hours)" data={data.week} series={[{ key: 'sleepMinutes', label: 'Sleep', color: 1 }]} height={190}
                scale={60} format={(v) => duration(v * 60)} target={{ value: data.sleepTargetHours * 60, label: 'Target' }} />
            </div>
          </>
        );
      }}
    </Load>
  );
}
