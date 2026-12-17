'use client';

import { Salad, Trash2, Utensils } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Toggle } from '@/components/ui/form';
import { Badge, Card, CardTitle, Empty, Load, PageHeader, Pager } from '@/components/ui/layout';
import { del, post, put } from '@/lib/api';
import { capitalise, dateTime } from '@/lib/format';
import { useAction, useApi, usePreferences } from '@/lib/hooks';
import type { Page, Preferences } from '@/lib/types';

interface Log { _id: string; mealType: string; description: string; healthy?: boolean; at: string }
interface Today { logs: Log[]; schedule: Preferences['mealSchedule']; remindersEnabled: boolean }
interface Suggestion { meal: string; name: string; why: string }

const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'] as const;

function mealNow() {
  const h = new Date().getHours();
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 19 ? 'snack' : 'dinner';
}

function MealList({ logs, onRemove }: { logs: Log[]; onRemove: (id: string) => void }) {
  return (
    <ul className="divide-y divide-line">
      {logs.map((l) => (
        <li key={l._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
          <span className="w-20 shrink-0 font-semibold">{capitalise(l.mealType)}</span>
          <span className="min-w-32 flex-1 truncate">{l.description || 'No description'}</span>
          {l.healthy && <Badge tone="good">Healthy</Badge>}
          <span className="shrink-0 text-muted">{dateTime(l.at)}</span>
          <Button variant="ghost" size="icon" aria-label="Remove meal" onClick={() => onRemove(l._id)}><Trash2 className="size-4" /></Button>
        </li>
      ))}
    </ul>
  );
}

export default function MealsPage() {
  const [page, setPage] = useState(1);
  const [mealType, setMealType] = useState<string>(mealNow);
  const [description, setDescription] = useState('');
  const [healthy, setHealthy] = useState(true);
  const { prefs, update } = usePreferences();
  const today = useApi<Today>('/meals/today');
  const history = useApi<Page<Log>>(`/meals/history?page=${page}&limit=10`);
  const ideas = useApi<Suggestion[]>(`/meals/suggestions?mealType=${mealType === 'other' ? 'snack' : mealType}`);
  const add = useAction<Record<string, unknown>>((body) => post('/meals/log', body), { onSuccess: () => setDescription('') });
  const remove = useAction<string>((id) => del(`/meals/log/${id}`));
  const schedule = useAction<Record<string, unknown>>((body) => put('/meals/schedule', body));

  return (
    <>
      <PageHeader title="Meals" description="Log what you eat, set meal times and get simple ideas. This is general guidance, not dietary advice." />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle icon={Utensils}>Log a meal</CardTitle>
          <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); add.mutate({ mealType, description, healthy }); }}>
            <Field label="Meal">
              <Select value={mealType} onChange={(e) => setMealType(e.target.value)}>
                {[...MEALS, 'other'].map((m) => <option key={m} value={m}>{capitalise(m)}</option>)}
              </Select>
            </Field>
            <Field label="What did you have? (optional)"><Input value={description} maxLength={200} onChange={(e) => setDescription(e.target.value)} /></Field>
            <Toggle label="It was a balanced meal" checked={healthy} onChange={setHealthy} />
            <Button type="submit" className="w-full" loading={add.isPending}>Save meal</Button>
          </form>
        </Card>
        <Card>
          <CardTitle>Meal times</CardTitle>
          <Load query={today}>
            {(data) => (
              <div className="space-y-1">
                <Toggle label="Meal reminders" checked={data.remindersEnabled} onChange={(remindersEnabled) => schedule.mutate({ remindersEnabled })} />
                {MEALS.map((meal) => (
                  <div key={meal} className="flex items-center gap-3 border-t border-line">
                    <div className="flex-1">
                      <Toggle label={capitalise(meal)} checked={data.schedule[meal].enabled}
                        onChange={(enabled) => schedule.mutate({ [meal]: { ...data.schedule[meal], enabled } })} />
                    </div>
                    <Input type="time" aria-label={`${meal} time`} className="!w-32" key={data.schedule[meal].time} defaultValue={data.schedule[meal].time}
                      onBlur={(e) => e.target.value && e.target.value !== data.schedule[meal].time && schedule.mutate({ [meal]: { ...data.schedule[meal], time: e.target.value } })} />
                  </div>
                ))}
              </div>
            )}
          </Load>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardTitle>Today</CardTitle>
          <Load query={today}>
            {(data) => data.logs.length === 0 ? <Empty icon={Utensils} title="No meals logged today" />
              : <MealList logs={data.logs} onRemove={(id) => remove.mutate(id)} />}
          </Load>
        </Card>
        <Card>
          <CardTitle icon={Salad} action={
            <Select aria-label="Diet preference" className="!h-9 !w-40" value={prefs?.dietPreference ?? 'any'} onChange={(e) => update.mutate({ dietPreference: e.target.value })}>
              <option value="any">Any diet</option><option value="vegetarian">Vegetarian</option><option value="vegan">Vegan</option>
            </Select>
          }>Ideas for {mealType === 'other' ? 'a snack' : mealType}</CardTitle>
          <Load query={ideas}>
            {(items) => (
              <ul className="space-y-3">
                {items.map((s) => (
                  <li key={s.name}>
                    <p className="text-sm font-semibold">{s.name}</p>
                    <p className="text-sm text-muted">{s.why}</p>
                  </li>
                ))}
              </ul>
            )}
          </Load>
        </Card>
      </div>

      <Card className="mt-4">
        <CardTitle>Meal history</CardTitle>
        <Load query={history}>
          {(data) => data.items.length === 0 ? <Empty icon={Utensils} title="No meals recorded yet" /> : (
            <>
              <MealList logs={data.items} onRemove={(id) => remove.mutate(id)} />
              <Pager page={data.page} pages={data.pages} onPage={setPage} />
            </>
          )}
        </Load>
      </Card>
    </>
  );
}
