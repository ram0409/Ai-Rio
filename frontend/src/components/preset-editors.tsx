'use client';

/** Lets each user choose the one-tap buttons on the entry screens. */
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { usePreferences } from '@/lib/hooks';
import type { QuickActivity } from '@/lib/types';
import { Button } from './ui/button';
import { Field, Input, Modal, Select } from './ui/form';

const MAX = 8;

function Editor({ title, open, setOpen, onSubmit, saving, onAdd, canAdd, children }: {
  title: string;
  open: boolean;
  setOpen: (open: boolean) => void;
  onSubmit: () => void;
  saving: boolean;
  onAdd: () => void;
  canAdd: boolean;
  children: ReactNode;
}) {
  return (
    <Modal open={open} onOpenChange={setOpen} title={title}>
      <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit(); }}>
        {children}
        <div className="flex justify-between gap-2">
          <Button type="button" variant="secondary" disabled={!canAdd} onClick={onAdd}><Plus className="size-4" />Add button</Button>
          <Button type="submit" loading={saving}>Save</Button>
        </div>
      </form>
    </Modal>
  );
}

const Remove = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <Button type="button" variant="ghost" size="icon" aria-label={label} onClick={onClick}><Trash2 className="size-4" /></Button>
);

const EditButton = ({ onClick }: { onClick: () => void }) => (
  <Button type="button" variant="ghost" onClick={onClick}><Pencil className="size-4" />Edit</Button>
);

export function WaterPresets({ amounts }: { amounts: number[] }) {
  const { update } = usePreferences();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<{ id: number; value: string }[]>([]);
  const edit = () => {
    setRows(amounts.map((n, id) => ({ id, value: String(n) })));
    setOpen(true);
  };
  const save = () =>
    update.mutate({ quickWaterMl: rows.map((r) => Number(r.value)) }, { onSuccess: () => setOpen(false) });

  return (
    <>
      <EditButton onClick={edit} />
      <Editor title="Quick add amounts" open={open} setOpen={setOpen} onSubmit={save} saving={update.isPending}
        canAdd={rows.length < MAX} onAdd={() => setRows([...rows, { id: Date.now(), value: '' }])}>
        {rows.map((row, i) => (
          <div key={row.id} className="flex items-center gap-2">
            <Input type="number" required min={1} max={3000} value={row.value} aria-label={`Amount ${i + 1} in millilitres`}
              onChange={(e) => setRows(rows.map((r) => (r.id === row.id ? { ...r, value: e.target.value } : r)))} />
            <span className="text-sm text-muted">ml</span>
            <Remove label={`Remove amount ${i + 1}`} onClick={() => setRows(rows.filter((r) => r.id !== row.id))} />
          </div>
        ))}
      </Editor>
    </>
  );
}

type Row = { id: number; label: string; type: QuickActivity['type']; minutes: string };

export function ActivityPresets({ activities, breakMinutes }: { activities: QuickActivity[]; breakMinutes: number }) {
  const { update } = usePreferences();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [rest, setRest] = useState('');
  const edit = () => {
    setRows(activities.map((a, id) => ({ id, label: a.label, type: a.type, minutes: String(a.durationMinutes) })));
    setRest(String(breakMinutes));
    setOpen(true);
  };
  const save = () =>
    update.mutate({
      quickActivities: rows.map(({ label, type, minutes }) => ({ label, type, durationMinutes: Number(minutes) })),
      breakMinutes: Number(rest),
    }, { onSuccess: () => setOpen(false) });
  const change = (id: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  return (
    <>
      <EditButton onClick={edit} />
      <Editor title="Quick activity buttons" open={open} setOpen={setOpen} onSubmit={save} saving={update.isPending}
        canAdd={rows.length < MAX} onAdd={() => setRows([...rows, { id: Date.now(), label: '', type: 'walk', minutes: '' }])}>
        {rows.map((row, i) => (
          <div key={row.id} className="flex flex-wrap items-center gap-2">
            <Input required maxLength={40} value={row.label} placeholder="Button name" aria-label={`Name of button ${i + 1}`}
              className="!w-40 flex-1" onChange={(e) => change(row.id, { label: e.target.value })} />
            <Select value={row.type} aria-label={`Activity of button ${i + 1}`} className="!w-32"
              onChange={(e) => change(row.id, { type: e.target.value as Row['type'] })}>
              <option value="walk">Walk</option><option value="stretch">Stretch</option><option value="stand">Standing</option><option value="exercise">Exercise</option>
            </Select>
            <Input type="number" required min={1} max={600} value={row.minutes} placeholder="Min" aria-label={`Minutes for button ${i + 1}`}
              className="!w-20" onChange={(e) => change(row.id, { minutes: e.target.value })} />
            <Remove label={`Remove button ${i + 1}`} onClick={() => setRows(rows.filter((r) => r.id !== row.id))} />
          </div>
        ))}
        <Field label="Break button length (minutes)">
          <Input type="number" required min={1} max={120} value={rest} onChange={(e) => setRest(e.target.value)} />
        </Field>
      </Editor>
    </>
  );
}
