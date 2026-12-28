'use client';

import { TEST_ALERT } from '@/components/realtime';
import { AlarmClock, BellRing, Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ReminderDialog } from '@/components/reminder-form';
import { Button } from '@/components/ui/button';
import { Field, Input, Toggle } from '@/components/ui/form';
import { Badge, Card, CardTitle, Empty, Load, PageHeader, Pager } from '@/components/ui/layout';
import { del, post, put } from '@/lib/api';
import { capitalise, dateTime, describeSchedule, relative, time } from '@/lib/format';
import { useAction, useApi, useNow, usePreferences } from '@/lib/hooks';
import type { Page, Reminder } from '@/lib/types';

interface HistoryItem { _id: string; title: string; status: 'triggered' | 'completed' | 'snoozed' | 'dismissed' | 'missed'; at: string }
const TONES = { triggered: 'info', completed: 'good', snoozed: 'neutral', dismissed: 'neutral', missed: 'warn' } as const;

function NotificationSettings() {
  const { prefs, update } = usePreferences();
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  useEffect(() => setPermission('Notification' in window ? Notification.permission : 'unsupported'), []);
  if (!prefs) return null;
  const { notifications, quietHours } = prefs;

  return (
    <Card>
      <CardTitle icon={BellRing}>Delivery</CardTitle>
      <Toggle label="Browser notifications" description="While HealthMate is open in a tab" checked={notifications.browser} onChange={(browser) => update.mutate({ notifications: { browser } })} />
      {notifications.browser && permission !== 'granted' && (
        permission === 'default'
          ? <Button size="sm" variant="secondary" onClick={() => void Notification.requestPermission().then(setPermission)}>Allow in this browser</Button>
          : <p className="text-xs text-warn">{permission === 'denied' ? 'Notifications are blocked in your browser’s site settings.' : 'This browser does not support notifications.'}</p>
      )}
      <Toggle label="Desktop app notifications" description="Arrive even when the browser is closed" checked={notifications.desktop} onChange={(desktop) => update.mutate({ notifications: { desktop } })} />
      <Toggle label="Voice announcements" description="Read reminders aloud" checked={notifications.voice} onChange={(voice) => update.mutate({ notifications: { voice } })} />
      <Button variant="secondary" size="sm" onClick={() => window.dispatchEvent(new Event(TEST_ALERT))}>Test voice alert</Button>
      <div className="mt-3 border-t border-line pt-3">
        <Toggle label="Quiet hours" description="Hold reminders during this time (bedtime reminder excepted)" checked={quietHours.enabled} onChange={(enabled) => update.mutate({ quietHours: { enabled } })} />
        <div className="grid grid-cols-2 gap-3">
          {(['start', 'end'] as const).map((key) => (
            <Field key={key} label={key === 'start' ? 'From' : 'Until'}>
              <Input type="time" key={quietHours[key]} defaultValue={quietHours[key]} disabled={!quietHours.enabled}
                onBlur={(e) => e.target.value && e.target.value !== quietHours[key] && update.mutate({ quietHours: { [key]: e.target.value } })} />
            </Field>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Times are in {prefs.timezone}.</p>
      </div>
    </Card>
  );
}

export default function RemindersPage() {
  const [editing, setEditing] = useState<Reminder | 'new' | null>(null);
  const [page, setPage] = useState(1);
  const now = useNow(15_000);
  const list = useApi<Page<Reminder>>('/reminders');
  const history = useApi<Page<HistoryItem>>(`/reminders/history?page=${page}&limit=10`);
  const toggle = useAction<{ id: string; enabled: boolean }>(({ id, enabled }) => put(`/reminders/${id}`, { enabled }));
  const snooze = useAction<string>((id) => post(`/reminders/${id}/snooze`, { minutes: 10 }));
  const complete = useAction<string>((id) => post(`/reminders/${id}/complete`));
  const remove = useAction<string>((id) => del(`/reminders/${id}`));

  return (
    <>
      <PageHeader title="Reminders" description="These run on the server, so they keep time even when this page is closed.">
        <Button onClick={() => setEditing('new')}><Plus className="size-4" />Add reminder</Button>
      </PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_20rem]">
        <Load query={list}>
          {({ items }) => items.length === 0 ? (
            <Card><Empty icon={AlarmClock} title="No reminders yet">Add one, or ask your assistant to remind you.</Empty></Card>
          ) : (
            <ul className="space-y-3">
              {items.map((r) => (
                <li key={r._id} className="glass rounded-2xl p-4">
                  <Toggle label={r.title} description={describeSchedule(r.schedule)} checked={r.enabled} onChange={(enabled) => toggle.mutate({ id: r._id, enabled })} />
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge>{capitalise(r.type)}</Badge>
                    {r.source !== 'user' && <Badge tone="info">{r.source === 'system' ? 'Built in' : 'From assistant'}</Badge>}
                    {r.enabled && r.nextTriggerAt && now && (
                      <span className="text-muted">{r.snoozedUntil ? 'Snoozed, ' : ''}Next {relative(r.nextTriggerAt, now)} ({time(r.nextTriggerAt)})</span>
                    )}
                    <div className="ml-auto flex gap-1">
                      {r.enabled && <Button size="sm" variant="ghost" onClick={() => snooze.mutate(r._id)}><AlarmClock className="size-3.5" />Snooze</Button>}
                      {r.enabled && <Button size="sm" variant="ghost" onClick={() => complete.mutate(r._id)}><Check className="size-3.5" />Done</Button>}
                      <Button size="sm" variant="ghost" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r)}><Pencil className="size-3.5" /></Button>
                      {!r.systemKey && <Button size="sm" variant="ghost" aria-label={`Delete ${r.title}`} onClick={() => window.confirm(`Delete “${r.title}”?`) && remove.mutate(r._id)}><Trash2 className="size-3.5" /></Button>}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Load>
        <div className="space-y-4">
          <NotificationSettings />
          <Card>
            <CardTitle>Reminder log</CardTitle>
            <Load query={history}>
              {(data) => data.items.length === 0 ? <Empty icon={AlarmClock} title="Nothing has fired yet" /> : (
                <>
                  <ul className="divide-y divide-line">
                    {data.items.map((h) => (
                      <li key={h._id} className="py-2 text-sm">
                        <div className="flex justify-between gap-2"><span className="truncate">{h.title}</span><Badge tone={TONES[h.status]}>{capitalise(h.status)}</Badge></div>
                        <span className="text-xs text-muted">{dateTime(h.at)}</span>
                      </li>
                    ))}
                  </ul>
                  <Pager page={data.page} pages={data.pages} onPage={setPage} />
                </>
              )}
            </Load>
          </Card>
        </div>
      </div>
      <ReminderDialog open={editing !== null} reminder={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />
    </>
  );
}
