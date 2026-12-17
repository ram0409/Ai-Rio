'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Orb } from '@/components/orb';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Toggle } from '@/components/ui/form';
import { post } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { WEEKDAYS } from '@/lib/format';
import { cn } from '@/lib/utils';

const STEPS = ['About you', 'Your day', 'Reminders'];

export default function Onboarding() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    fullName: '', age: '', occupation: '', language: 'en',
    workStart: '09:00', workEnd: '18:00', workDays: [1, 2, 3, 4, 5], wakeTime: '07:00', sleepTime: '23:00',
    waterTargetMl: '2500', water: true, eye: true, stand: true, meals: true, sleep: true, voice: false, browser: true,
  });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    if (user === null) router.replace('/login');
    if (user) set({ fullName: user.fullName });
  }, [user, router]);

  // Each skipped step simply leaves the sensible defaults in place.
  async function finish(skipped: number[] = []) {
    setSaving(true);
    const profile: Record<string, unknown> = {};
    const preferences: Record<string, unknown> = { timezone: Intl.DateTimeFormat().resolvedOptions().timeZone };
    if (!skipped.includes(0)) {
      if (form.fullName.trim().length >= 2) profile.fullName = form.fullName.trim();
      if (form.age) profile.age = Number(form.age);
      profile.occupation = form.occupation.trim();
      preferences.language = form.language;
    }
    if (!skipped.includes(1)) {
      Object.assign(preferences, {
        workStart: form.workStart, workEnd: form.workEnd, workDays: form.workDays, wakeTime: form.wakeTime, sleepTime: form.sleepTime,
      });
    }
    if (!skipped.includes(2)) {
      preferences.waterTargetMl = Number(form.waterTargetMl);
      preferences.reminders = {
        water: { enabled: form.water }, eye: { enabled: form.eye }, stand: { enabled: form.stand },
        meals: { enabled: form.meals }, sleep: { enabled: form.sleep },
      };
      preferences.notifications = { browser: form.browser, voice: form.voice };
      if (form.browser && 'Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    }
    try {
      const { data } = await post<{ user: NonNullable<typeof user> }>('/users/onboarding', { profile, preferences });
      setUser(data.user);
      router.replace('/dashboard');
    } catch (error) {
      toast.error((error as Error).message);
      setSaving(false);
    }
  }

  const [skips, setSkips] = useState<number[]>([]);
  const advance = (skip: boolean) => {
    const next = skip ? [...skips.filter((s) => s !== step), step] : skips.filter((s) => s !== step);
    setSkips(next);
    if (step < STEPS.length - 1) setStep(step + 1);
    else void finish(next);
  };

  if (!user) return null;
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-6 px-4 py-10">
      <div className="flex items-center gap-4">
        <Orb size={56} />
        <div>
          <h1 className="text-2xl font-semibold">Set up your day</h1>
          <p className="text-sm text-muted">Everything here is optional and can be changed later.</p>
        </div>
      </div>
      <ol className="grid grid-cols-3 gap-2 text-sm">
        {STEPS.map((label, index) => (
          <li key={label} aria-current={index === step ? 'step' : undefined}
            className={cn('border-t-2 pt-2 font-semibold', index <= step ? 'border-indigo text-ink' : 'border-line text-muted')}>
            {label}
          </li>
        ))}
      </ol>
      <form className="glass space-y-4 rounded-3xl p-6" onSubmit={(e) => { e.preventDefault(); advance(false); }}>
        {step === 0 && (
          <>
            <Field label="Full name"><Input value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} minLength={2} maxLength={80} /></Field>
            <Field label="Email"><Input value={user.email} readOnly className="opacity-60" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Age (optional)"><Input type="number" min={10} max={120} value={form.age} onChange={(e) => set({ age: e.target.value })} /></Field>
              <Field label="Occupation"><Input value={form.occupation} maxLength={80} placeholder="Software developer" onChange={(e) => set({ occupation: e.target.value })} /></Field>
            </div>
            <Field label="Assistant language">
              <Select value={form.language} onChange={(e) => set({ language: e.target.value })}>
                <option value="en">English</option><option value="ta">தமிழ் (Tamil)</option>
              </Select>
            </Field>
          </>
        )}
        {step === 1 && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Work starts"><Input type="time" required value={form.workStart} onChange={(e) => set({ workStart: e.target.value })} /></Field>
              <Field label="Work ends"><Input type="time" required value={form.workEnd} onChange={(e) => set({ workEnd: e.target.value })} /></Field>
              <Field label="Wake up"><Input type="time" required value={form.wakeTime} onChange={(e) => set({ wakeTime: e.target.value })} /></Field>
              <Field label="Go to sleep"><Input type="time" required value={form.sleepTime} onChange={(e) => set({ sleepTime: e.target.value })} /></Field>
            </div>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Work days</legend>
              <div className="flex flex-wrap gap-2">
                {WEEKDAYS.map((day, i) => {
                  const on = form.workDays.includes(i + 1);
                  return (
                    <button key={day} type="button" aria-pressed={on}
                      className={cn('cursor-pointer rounded-lg border px-3 py-2 text-sm font-semibold', on ? 'border-indigo bg-indigo/20' : 'border-line text-muted')}
                      onClick={() => set({ workDays: on && form.workDays.length > 1 ? form.workDays.filter((d) => d !== i + 1) : [...new Set([...form.workDays, i + 1])] })}>
                      {day}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </>
        )}
        {step === 2 && (
          <>
            <Field label="Daily water target (ml)"><Input type="number" min={500} max={8000} step={100} required value={form.waterTargetMl} onChange={(e) => set({ waterTargetMl: e.target.value })} /></Field>
            <div className="divide-y divide-line">
              <Toggle label="Water" description="Every hour while you are awake" checked={form.water} onChange={(water) => set({ water })} />
              <Toggle label="Eye breaks" description="Every 20 minutes during work" checked={form.eye} onChange={(eye) => set({ eye })} />
              <Toggle label="Stand up" description="Every 50 minutes during work" checked={form.stand} onChange={(stand) => set({ stand })} />
              <Toggle label="Meals" checked={form.meals} onChange={(meals) => set({ meals })} />
              <Toggle label="Bedtime" checked={form.sleep} onChange={(sleep) => set({ sleep })} />
              <Toggle label="Browser notifications" description="Your browser will ask for permission" checked={form.browser} onChange={(browser) => set({ browser })} />
              <Toggle label="Read reminders aloud" checked={form.voice} onChange={(voice) => set({ voice })} />
            </div>
          </>
        )}
        <div className="flex items-center justify-between gap-3 pt-2">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</Button>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={saving} onClick={() => advance(true)}>Skip</Button>
            <Button type="submit" loading={saving}>{step === STEPS.length - 1 ? 'Finish' : 'Continue'}</Button>
          </div>
        </div>
      </form>
    </main>
  );
}
