'use client';

import { useState } from 'react';
import { post, put } from '@/lib/api';
import { WEEKDAYS, capitalise } from '@/lib/format';
import { useAction } from '@/lib/hooks';
import type { Reminder, ReminderType, Schedule } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Button } from './ui/button';
import { Field, Input, Modal, Select, Toggle } from './ui/form';

export const REMINDER_TYPES: ReminderType[] = ['water', 'eye', 'stretch', 'stand', 'walk', 'food', 'sleep', 'custom'];

const DEFAULT_TITLES: Record<ReminderType, string> = {
  water: 'Drink water', eye: 'Eye break', stretch: 'Stretch', stand: 'Stand up', walk: 'Take a walk', food: 'Meal time', sleep: 'Go to sleep', custom: '',
};

function initial(reminder: Reminder | null, type: ReminderType) {
  const s: Partial<Schedule> = reminder?.schedule ?? {};
  return {
    type: reminder?.type ?? type,
    title: reminder?.title ?? DEFAULT_TITLES[type],
    message: reminder?.message ?? '',
    kind: s.kind ?? (['custom', 'food', 'sleep'].includes(type) ? 'daily' : 'interval'),
    time: s.time ?? '10:00',
    date: s.date ?? new Date().toLocaleDateString('en-CA'),
    days: s.days ?? [1, 2, 3, 4, 5],
    intervalMinutes: String(s.intervalMinutes ?? 60),
    windowStart: s.windowStart ?? '09:00',
    windowEnd: s.windowEnd ?? '18:00',
    voice: reminder?.voice ?? true,
  };
}

function Form({ reminder, type, onDone }: { reminder: Reminder | null; type: ReminderType; onDone: () => void }) {
  const [form, setForm] = useState(() => initial(reminder, type));
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const save = useAction<Record<string, unknown>>((body) => (reminder ? put(`/reminders/${reminder._id}`, body) : post('/reminders', body)), { onSuccess: onDone });
  const builtIn = !!reminder?.systemKey;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const { kind, time, date, days, windowStart, windowEnd } = form;
    const schedule: Schedule =
      kind === 'once' ? { kind, date, time }
        : kind === 'daily' ? { kind, time }
          : kind === 'weekly' ? { kind, time, days }
            : { kind, intervalMinutes: Number(form.intervalMinutes), windowStart, windowEnd, days: reminder?.schedule.days ?? [1, 2, 3, 4, 5, 6, 7] };
    save.mutate({ type: form.type, title: form.title, message: form.message, voice: form.voice, schedule });
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Type">
          <Select value={form.type} disabled={builtIn} onChange={(e) => {
            const next = e.target.value as ReminderType;
            set({ type: next, title: form.title === DEFAULT_TITLES[form.type] ? DEFAULT_TITLES[next] : form.title });
          }}>
            {REMINDER_TYPES.map((t) => <option key={t} value={t}>{capitalise(t)}</option>)}
          </Select>
        </Field>
        <Field label="Repeats">
          <Select value={form.kind} disabled={builtIn} onChange={(e) => set({ kind: e.target.value as Schedule['kind'] })}>
            <option value="once">Once</option><option value="daily">Every day</option><option value="weekly">On selected days</option><option value="interval">Every few minutes</option>
          </Select>
        </Field>
      </div>
      <Field label="Title"><Input required maxLength={100} value={form.title} onChange={(e) => set({ title: e.target.value })} /></Field>
      <Field label="Message (optional)"><Input maxLength={240} value={form.message} onChange={(e) => set({ message: e.target.value })} /></Field>
      {form.kind === 'interval' ? (
        <div className="grid grid-cols-3 gap-3">
          <Field label="Every (min)"><Input type="number" required min={5} max={1440} value={form.intervalMinutes} onChange={(e) => set({ intervalMinutes: e.target.value })} /></Field>
          <Field label="From"><Input type="time" required value={form.windowStart} onChange={(e) => set({ windowStart: e.target.value })} /></Field>
          <Field label="Until"><Input type="time" required value={form.windowEnd} onChange={(e) => set({ windowEnd: e.target.value })} /></Field>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {form.kind === 'once' && <Field label="Date"><Input type="date" required value={form.date} onChange={(e) => set({ date: e.target.value })} /></Field>}
          <Field label="Time"><Input type="time" required value={form.time} onChange={(e) => set({ time: e.target.value })} /></Field>
        </div>
      )}
      {form.kind === 'weekly' && (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Days</legend>
          <div className="flex flex-wrap gap-2">
            {WEEKDAYS.map((day, i) => {
              const on = form.days.includes(i + 1);
              return (
                <button key={day} type="button" aria-pressed={on}
                  className={cn('cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-semibold', on ? 'border-indigo bg-indigo/20' : 'border-line text-muted')}
                  onClick={() => set({ days: on && form.days.length > 1 ? form.days.filter((d) => d !== i + 1) : [...new Set([...form.days, i + 1])].sort() })}>
                  {day}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}
      <Toggle label="Announce by voice" description="When voice announcements are turned on" checked={form.voice} onChange={(voice) => set({ voice })} />
      <Button type="submit" className="w-full" loading={save.isPending}>{reminder ? 'Save changes' : 'Add reminder'}</Button>
    </form>
  );
}

export function ReminderDialog({ open, onClose, reminder = null, type = 'custom' }: {
  open: boolean;
  onClose: () => void;
  reminder?: Reminder | null;
  type?: ReminderType;
}) {
  return (
    <Modal open={open} onOpenChange={(value) => !value && onClose()} title={reminder ? 'Edit reminder' : 'New reminder'}>
      <Form reminder={reminder} type={type} onDone={onClose} />
    </Modal>
  );
}
