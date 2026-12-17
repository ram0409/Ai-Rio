'use client';

import { Activity, BellRing, Droplets, Eye, History, Moon, Utensils } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select } from '@/components/ui/form';
import { Card, Empty, Load, PageHeader, Pager } from '@/components/ui/layout';
import { describeEvent, time } from '@/lib/format';
import { useApi } from '@/lib/hooks';
import type { Page, TimelineItem } from '@/lib/types';

const ICONS = { water: Droplets, eye: Eye, activity: Activity, sleep: Moon, meal: Utensils, reminder: BellRing };

export default function HistoryPage() {
  const [filter, setFilter] = useState({ type: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const params = new URLSearchParams({ page: String(page), limit: '25', ...Object.fromEntries(Object.entries(filter).filter(([, v]) => v)) });
  const query = useApi<Page<TimelineItem>>(`/history?${params}`);
  const change = (patch: Partial<typeof filter>) => {
    setFilter((f) => ({ ...f, ...patch }));
    setPage(1);
  };

  return (
    <>
      <PageHeader title="History" description="Everything you have recorded, newest first." />
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Type" className="min-w-40 flex-1">
            <Select value={filter.type} onChange={(e) => change({ type: e.target.value })}>
              <option value="">Everything</option><option value="water">Water</option><option value="meal">Meals</option><option value="sleep">Sleep</option>
              <option value="activity">Activity</option><option value="eye">Eye breaks</option><option value="reminder">Reminders</option>
            </Select>
          </Field>
          <Field label="From"><Input type="date" value={filter.from} max={filter.to || undefined} onChange={(e) => change({ from: e.target.value })} /></Field>
          <Field label="To"><Input type="date" value={filter.to} min={filter.from || undefined} onChange={(e) => change({ to: e.target.value })} /></Field>
          <Button variant="secondary" onClick={() => change({ type: '', from: '', to: '' })}>Clear</Button>
        </div>
      </Card>
      <Load query={query}>
        {(data) => {
          if (!data.items.length) return <Card><Empty icon={History} title="Nothing matches">Change the filters or log something new.</Empty></Card>;
          const groups = new Map<string, TimelineItem[]>();
          for (const item of data.items) {
            const day = new Date(item.at).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
            groups.set(day, [...(groups.get(day) ?? []), item]);
          }
          return (
            <>
              {[...groups].map(([day, items]) => (
                <Card key={day} className="mb-4">
                  <h2 className="mb-2 text-base font-semibold">{day}</h2>
                  <ul className="divide-y divide-line">
                    {items.map((item) => {
                      const Icon = ICONS[item.kind];
                      return (
                        <li key={item._id} className="flex items-center gap-3 py-2.5 text-sm">
                          <Icon className="size-4 shrink-0 text-indigo" aria-hidden />
                          <span className="min-w-0 flex-1 truncate">{describeEvent(item)}</span>
                          <span className="shrink-0 text-muted">{time(item.at)}</span>
                        </li>
                      );
                    })}
                  </ul>
                </Card>
              ))}
              <Pager page={data.page} pages={data.pages} onPage={setPage} />
            </>
          );
        }}
      </Load>
    </>
  );
}
