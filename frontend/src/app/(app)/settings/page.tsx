'use client';

import { Download, Trash2 } from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Field, Input, Modal, Select, Toggle } from '@/components/ui/form';
import { Badge, Card, CardTitle, Load, PageHeader, Skeleton } from '@/components/ui/layout';
import { del, download, post, setAccessToken } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { WEEKDAYS, dateTime } from '@/lib/format';
import { useAction, useApi, usePreferences } from '@/lib/hooks';
import { speak, getChosenVoice, setChosenVoice, useVoices } from '@/lib/speech';
import type { Preferences } from '@/lib/types';
import { cn } from '@/lib/utils';

const TABS = [
  ['voice', 'Language and voice'],
  ['assistant', 'AI model'],
  ['goals', 'Day and goals'],
  ['reminders', 'Reminders'],
  ['privacy', 'Privacy and data'],
  ['desktop', 'Desktop app'],
  ['appearance', 'Appearance'],
  ['account', 'Account'],
] as const;

type Save = (patch: Record<string, unknown>) => void;
interface Panel { prefs: Preferences; save: Save }

/** Saves when the user leaves the field, if the value changed and is valid. */
function Committed({ value, onCommit, ...props }: { value: string | number; onCommit: (value: string) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value'>) {
  return (
    <Input {...props} key={value} defaultValue={value}
      onBlur={(e) => {
        if (!e.target.checkValidity()) return void toast.error(e.target.validationMessage);
        if (e.target.value && e.target.value !== String(value)) onCommit(e.target.value);
      }} />
  );
}

function VoicePanel({ prefs, save }: Panel) {
  const status = useApi<{ transcription: boolean }>('/ai/status');
  const lang = prefs.language === 'ta' ? 'ta-IN' : 'en-IN';
  return (
    <Card className="space-y-3">
      <CardTitle>Language and voice</CardTitle>
      <Field label="Assistant and reminder language">
        <Select value={prefs.language} onChange={(e) => save({ language: e.target.value })}>
          <option value="en">English</option><option value="ta">தமிழ் (Tamil)</option>
        </Select>
      </Field>
      <Field label="Rio's voice">
        <Select value={prefs.voice.gender} onChange={(e) => save({ voice: { gender: e.target.value } })}>
          <option value="female">Female</option>
          <option value="male">Male</option>
        </Select>
      </Field>
      <ComputerVoice lang={lang} options={prefs.voice} />
      <Toggle label="Mute spoken replies" checked={prefs.voice.muted} onChange={(muted) => save({ voice: { muted } })} />
      <Toggle label="Speak replies to typed messages" checked={prefs.voice.autoSpeak} onChange={(autoSpeak) => save({ voice: { autoSpeak } })} />
      <Field label={`Speaking speed: ${prefs.voice.rate}×`}>
        <input type="range" min={0.5} max={2} step={0.1} className="w-full accent-(--indigo)" key={prefs.voice.rate} defaultValue={prefs.voice.rate}
          onPointerUp={(e) => save({ voice: { rate: Number(e.currentTarget.value) } })} onKeyUp={(e) => save({ voice: { rate: Number(e.currentTarget.value) } })} />
      </Field>
      <Button variant="secondary" onClick={() => speak(prefs.language === 'ta' ? 'வணக்கம், நான் ரியோ.' : 'Hello, I am Rio.', lang, prefs.voice)}>Test voice</Button>
    </Card>
  );
}

/** Which of this computer's voices reads replies when ElevenLabs is not set up. */
function ComputerVoice({ lang, options }: { lang: string; options: { gender: 'female' | 'male'; volume: number; rate: number } }) {
  const voices = useVoices();
  const [chosen, setChosen] = useState('');
  useEffect(() => setChosen(getChosenVoice()), []);
  const pick = (name: string) => {
    setChosenVoice(name);
    setChosen(name);
    const voice = voices.find((v) => v.name === name);
    const spoken = voice?.lang ?? lang;
    speak(spoken.startsWith('ta') ? 'வணக்கம், நான் ரியோ.' : 'Hello, I am Rio. How can I help you?', spoken, options);
  };
  return (
    <Field label="Voice on this computer" hint="Choosing one plays a sample. Microsoft Edge offers the most natural voices, including Tamil.">
      <Select value={chosen} onChange={(e) => pick(e.target.value)}>
        <option value="">Automatic (matches female or male)</option>
        {voices.map((v) => <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>)}
      </Select>
    </Field>
  );
}

function AssistantPanel({ prefs, save }: Panel) {
  const status = useApi<{ provider: string; model: string; available: boolean; modelInstalled: boolean }>('/ai/status');
  const models = useApi<{ default: string; models: string[] }>('/ai/models');
  return (
    <Card className="space-y-3">
      <CardTitle action={status.data && (status.data.available && status.data.modelInstalled ? <Badge tone="good">Ready</Badge> : <Badge tone="warn">Not ready</Badge>)}>AI model</CardTitle>
      <Field label="Model" hint={models.error ? models.error.message : 'Models installed on the AI server'}>
        <Select value={prefs.ai.model} onChange={(e) => save({ ai: { model: e.target.value } })}>
          <option value="">Server default ({models.data?.default ?? '…'})</option>
          {models.data?.models.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
      </Field>
      <Toggle label="Let the assistant see today’s numbers" description="Water, screen time, breaks, sleep and upcoming reminders"
        checked={prefs.ai.useHealthContext} onChange={(useHealthContext) => save({ ai: { useHealthContext } })} />
      <p className="text-sm text-muted">The model can only suggest changes. Nothing is saved until you confirm it.</p>
    </Card>
  );
}

function GoalsPanel({ prefs, save }: Panel) {
  return (
    <Card className="space-y-3">
      <CardTitle>Day and goals</CardTitle>
      <div className="grid gap-3 sm:grid-cols-2">
        {([['workStart', 'Work starts'], ['workEnd', 'Work ends'], ['wakeTime', 'Wake up'], ['sleepTime', 'Bedtime']] as const).map(([key, label]) => (
          <Field key={key} label={label}><Committed type="time" value={prefs[key]} onCommit={(v) => save({ [key]: v })} /></Field>
        ))}
        <Field label="Water target (ml)"><Committed type="number" min={500} max={8000} value={prefs.waterTargetMl} onCommit={(v) => save({ waterTargetMl: Number(v) })} /></Field>
        <Field label="Sleep target (hours)"><Committed type="number" min={4} max={12} step={0.5} value={prefs.sleepTargetHours} onCommit={(v) => save({ sleepTargetHours: Number(v) })} /></Field>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-semibold">Work days</legend>
        <div className="flex flex-wrap gap-2">
          {WEEKDAYS.map((day, i) => {
            const on = prefs.workDays.includes(i + 1);
            return (
              <button key={day} type="button" aria-pressed={on}
                className={cn('cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-semibold', on ? 'border-indigo bg-indigo/20' : 'border-line text-muted')}
                onClick={() => {
                  const next = on ? prefs.workDays.filter((d) => d !== i + 1) : [...prefs.workDays, i + 1].sort();
                  if (next.length) save({ workDays: next });
                }}>
                {day}
              </button>
            );
          })}
        </div>
      </fieldset>
      <Field label="Timezone">
        <Select value={prefs.timezone} onChange={(e) => save({ timezone: e.target.value })}>
          {[...new Set([prefs.timezone, ...Intl.supportedValuesOf('timeZone')])].map((tz) => <option key={tz} value={tz}>{tz}</option>)}
        </Select>
      </Field>
    </Card>
  );
}

function RemindersPanel({ prefs, save }: Panel) {
  const items = [['water', 'Water'], ['eye', 'Eye breaks'], ['stand', 'Stand up'], ['stretch', 'Stretch'], ['walk', 'Walk']] as const;
  return (
    <Card>
      <CardTitle action={<Link href="/reminders" className="text-sm font-semibold text-electric">Delivery and quiet hours</Link>}>Reminder preferences</CardTitle>
      <div className="divide-y divide-line">
        {items.map(([key, label]) => (
          <div key={key} className="flex items-center gap-3">
            <div className="flex-1">
              <Toggle label={label} description={`Every ${prefs.reminders[key].intervalMinutes} minutes`} checked={prefs.reminders[key].enabled}
                onChange={(enabled) => save({ reminders: { [key]: { enabled } } })} />
            </div>
            <Committed type="number" min={5} max={480} aria-label={`${label} interval in minutes`} className="!w-24" value={prefs.reminders[key].intervalMinutes}
              onCommit={(v) => save({ reminders: { [key]: { intervalMinutes: Number(v) } } })} />
          </div>
        ))}
        <Toggle label="Meals" description="At your meal times" checked={prefs.reminders.meals.enabled} onChange={(enabled) => save({ reminders: { meals: { enabled } } })} />
        <Toggle label="Bedtime" description="30 minutes before" checked={prefs.reminders.sleep.enabled} onChange={(enabled) => save({ reminders: { sleep: { enabled } } })} />
      </div>
    </Card>
  );
}

function PrivacyPanel({ prefs, save }: Panel) {
  const clear = useAction<void>(() => del('/ai/conversations'));
  return (
    <div className="space-y-4">
      <Card>
        <CardTitle>Monitoring permission</CardTitle>
        <Toggle label="Allow screen time monitoring" description="Lets the desktop app send active and idle time"
          checked={prefs.privacy.screenTimeConsent} onChange={(screenTimeConsent) => save({ privacy: { screenTimeConsent } })} />
        <Toggle label="Include application names" description="For example Code or Chrome. Never window titles, keystrokes or screenshots."
          checked={prefs.privacy.appTrackingConsent} disabled={!prefs.privacy.screenTimeConsent} onChange={(appTrackingConsent) => save({ privacy: { appTrackingConsent } })} />
      </Card>
      <Card className="space-y-3">
        <CardTitle>Your data</CardTitle>
        <Toggle label="Keep assistant conversations" description="When off, new conversations are erased after about an hour"
          checked={prefs.privacy.keepConversations} onChange={(keepConversations) => save({ privacy: { keepConversations } })} />
        <Field label="Keep tracking records for" hint="Older records are deleted automatically">
          <Select value={prefs.privacy.retentionDays} onChange={(e) => save({ privacy: { retentionDays: Number(e.target.value) } })}>
            {[...new Set([30, 90, 180, 365, 730, 3650, prefs.privacy.retentionDays])].sort((a, b) => a - b).map((d) => <option key={d} value={d}>{d} days</option>)}
          </Select>
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => download('/users/export', 'healthmate-data.json').catch((e) => toast.error(e.message))}><Download className="size-4" />Export my data</Button>
          <Button variant="danger" loading={clear.isPending} onClick={() => window.confirm('Delete all assistant conversations?') && clear.mutate()}><Trash2 className="size-4" />Clear conversations</Button>
        </div>
        <p className="text-xs text-muted">Microphone recordings are never stored. The microphone is only used while you press the button.</p>
      </Card>
    </div>
  );
}

function DesktopPanel({ prefs, save }: Panel) {
  const [status, setStatus] = useState<DesktopStatus | null>(null);
  const [isDesktop, setIsDesktop] = useState(false);
  const devices = useApi<{ id: string; name: string; lastSeenAt: string }[]>('/auth/devices');
  const revoke = useAction<string>((id) => del(`/auth/devices/${id}`));
  const connect = useAction<void, DesktopStatus>(async () => {
    const { data } = await post<{ token: string }>('/auth/device-token', { name: `${window.healthmate ? 'Desktop' : ''} ${navigator.platform}`.trim() });
    return { data: await window.healthmate!.connect(data.token), message: 'This computer is connected' };
  }, { onSuccess: setStatus });
  const refresh = useCallback(() => void window.healthmate?.status().then(setStatus), []);

  useEffect(() => {
    setIsDesktop(!!window.healthmate);
    refresh();
  }, [refresh]);

  async function monitoring(monitoringOn: boolean, appTracking: boolean) {
    // The native dialog comes first, so cancelling it never leaves the account consenting.
    // The desktop app makes its first upload a minute later, after this save.
    const next = await window.healthmate!.setMonitoring({ monitoring: monitoringOn, appTracking });
    setStatus(next);
    if (next.monitoring === monitoringOn && next.appTracking === appTracking) {
      save({ privacy: { screenTimeConsent: monitoringOn, appTrackingConsent: appTracking } });
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardTitle action={status && (status.connected ? <Badge tone="good">Connected</Badge> : <Badge tone="warn">Not connected</Badge>)}>This computer</CardTitle>
        {!isDesktop ? (
          <p className="text-sm text-muted">Open HealthMate in the desktop app to set up monitoring and notifications that work with the browser closed. From the project folder run <code className="font-semibold">npm run dev:desktop</code>.</p>
        ) : !status?.connected ? (
          <>
            <p className="mb-3 text-sm text-muted">Connect this computer to receive reminders in the background. Monitoring stays off until you turn it on.</p>
            <Button loading={connect.isPending} onClick={() => connect.mutate()}>Connect this computer</Button>
          </>
        ) : (
          <>
            <Toggle label="Monitor screen time on this computer" description="Active and idle time" checked={status.monitoring && prefs.privacy.screenTimeConsent}
              onChange={(on) => void monitoring(on, on && status.appTracking)} />
            <Toggle label="Record application names" description="Names only, never window titles or content" checked={status.appTracking && prefs.privacy.appTrackingConsent}
              disabled={!status.monitoring} onChange={(on) => void monitoring(status.monitoring, on)} />
            <Toggle label="Start HealthMate when I sign in" checked={status.startAtLogin} onChange={(on) => void window.healthmate!.setStartAtLogin(on).then(setStatus)} />
          </>
        )}
      </Card>
      <Card>
        <CardTitle>Connected desktop apps</CardTitle>
        <Load query={devices}>
          {(list) => list.length === 0 ? <p className="text-sm text-muted">None.</p> : (
            <ul className="divide-y divide-line">
              {list.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span><strong>{d.name}</strong> <span className="text-muted">last seen {dateTime(d.lastSeenAt)}</span></span>
                  <Button size="sm" variant="danger" onClick={() => { revoke.mutate(d.id); void window.healthmate?.disconnect().then(refresh); }}>Disconnect</Button>
                </li>
              ))}
            </ul>
          )}
        </Load>
      </Card>
    </div>
  );
}

function AppearancePanel({ save }: Panel) {
  const { theme, setTheme } = useTheme();
  return (
    <Card>
      <CardTitle>Appearance</CardTitle>
      <div className="flex gap-2" role="group" aria-label="Theme">
        {(['dark', 'light', 'system'] as const).map((value) => (
          <Button key={value} variant={theme === value ? 'primary' : 'secondary'} aria-pressed={theme === value}
            onClick={() => { setTheme(value); save({ theme: value }); }}>
            {value[0]!.toUpperCase() + value.slice(1)}
          </Button>
        ))}
      </div>
    </Card>
  );
}

function AccountPanel() {
  const { setUser } = useAuth();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const remove = useAction<void>(() => del('/users/account', { password }), {
    onSuccess: () => {
      void window.healthmate?.disconnect();
      setAccessToken(null);
      setUser(null);
      router.replace('/register');
    },
  });
  return (
    <Card>
      <CardTitle>Account</CardTitle>
      <p className="text-sm text-muted">Edit your name and password on your <Link className="font-semibold text-electric" href="/profile">profile</Link>.</p>
      <div className="mt-5 border-t border-line pt-4">
        <p className="mb-3 text-sm">Deleting your account removes your profile and every record. This cannot be undone.</p>
        <Button variant="danger" onClick={() => setOpen(true)}>Delete account</Button>
      </div>
      <Modal open={open} onOpenChange={setOpen} title="Delete your account?" description="Enter your password to confirm. Export your data first if you want a copy.">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); remove.mutate(); }}>
          <Field label="Password"><Input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          <Button type="submit" variant="danger" className="w-full" loading={remove.isPending}>Delete everything</Button>
        </form>
      </Modal>
    </Card>
  );
}

const PANELS = {
  voice: VoicePanel, assistant: AssistantPanel, goals: GoalsPanel, reminders: RemindersPanel,
  privacy: PrivacyPanel, desktop: DesktopPanel, appearance: AppearancePanel, account: AccountPanel,
};

function Settings() {
  const router = useRouter();
  const requested = useSearchParams().get('tab') as keyof typeof PANELS | null;
  const tab = requested && requested in PANELS ? requested : 'voice';
  const preferences = usePreferences();
  const Panel = PANELS[tab];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[14rem_1fr]">
      <nav aria-label="Settings sections" className="glass flex gap-1 overflow-x-auto rounded-2xl p-2 lg:flex-col">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" aria-current={tab === key ? 'page' : undefined} onClick={() => router.replace(`/settings?tab=${key}`, { scroll: false })}
            className={cn('shrink-0 cursor-pointer rounded-xl px-3 py-2 text-left text-sm font-semibold', tab === key ? 'bg-indigo/18 text-ink' : 'text-muted hover:bg-raised')}>
            {label}
          </button>
        ))}
      </nav>
      <div className="max-w-2xl">
        <Load query={preferences}>{(prefs) => <Panel prefs={prefs} save={(patch) => preferences.update.mutate(patch)} />}</Load>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="Settings" />
      <Suspense fallback={<Skeleton className="h-96" />}><Settings /></Suspense>
    </>
  );
}
