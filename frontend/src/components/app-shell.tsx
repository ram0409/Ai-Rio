'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity, BarChart3, Bell, BellRing, Droplets, Eye, History, LayoutDashboard, LogOut, MailWarning, Menu, Mic, Monitor,
  Moon, Settings, Sun, UserRound, Utensils, X,
} from 'lucide-react';
import { useTheme } from 'next-themes';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { post, put } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { relative, time } from '@/lib/format';
import { useAction, useApi, useNow, usePreferences } from '@/lib/hooks';
import type { Notification, Page } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useEyeBreak } from './eye-break';
import { Orb } from './orb';
import { RIO_WAKE, RioListener } from './rio-listener';
import { Button } from './ui/button';
import { Empty, Load } from './ui/layout';

const NAV = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/assistant', label: 'Assistant', icon: Mic },
  { href: '/water-tracker', label: 'Water', icon: Droplets },
  { href: '/screen-time', label: 'Screen time', icon: Monitor },
  { href: '/eye-care', label: 'Eye care', icon: Eye },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/sleep', label: 'Sleep', icon: Moon },
  { href: '/meals', label: 'Meals', icon: Utensils },
  { href: '/reminders', label: 'Reminders', icon: BellRing },
  { href: '/insights', label: 'Insights', icon: BarChart3 },
  { href: '/history', label: 'History', icon: History },
  { href: '/settings', label: 'Settings', icon: Settings },
];

function Brand() {
  return (
    <Link href="/dashboard" className="flex items-center gap-3 px-2">
      <Orb size={30} />
      <span className="font-display text-lg font-semibold">HealthMate</span>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname();
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {NAV.map(({ href, label, icon: Icon }) => {
        const active = path === href;
        return (
          <Link key={href} href={href} onClick={onNavigate} aria-current={active ? 'page' : undefined}
            className={cn('relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
              active ? 'text-ink' : 'text-muted hover:bg-raised hover:text-ink')}>
            {active && (
              <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl border border-indigo/35 bg-indigo/15"
                transition={{ type: 'spring', stiffness: 420, damping: 36 }} />
            )}
            <Icon className={cn('relative size-4.5', active && 'text-indigo')} aria-hidden />
            <span className="relative">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function NotificationPanel() {
  const [open, setOpen] = useState(false);
  const startEyeBreak = useEyeBreak();
  const query = useApi<Page<Notification> & { unread: number }>('/notifications?limit=20', { refetchInterval: 30_000 });
  const act = useAction<string>((url) => post(url), { quiet: true });
  const snooze = useAction<string>((id) => post(`/reminders/${id}/snooze`, { minutes: 10 }));
  const unread = query.data?.unread ?? 0;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <Button variant="secondary" size="icon" className="relative" aria-label={`Notifications, ${unread} unread`}>
          <Bell className="size-4.5" />
          {unread > 0 && (
            <span className="absolute -top-1.5 -right-1.5 grid min-w-5 place-items-center rounded-full bg-purple px-1 text-[0.7rem] font-bold text-white">
              {unread > 9 ? '9+' : unread}
            </span>
          )}
        </Button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[#030616]/55" />
        <DialogPrimitive.Content aria-describedby={undefined}
          className="fixed inset-y-0 right-0 z-50 flex w-[min(24rem,100vw)] flex-col border-l border-line bg-solid p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <DialogPrimitive.Title className="font-display text-lg font-semibold">Notifications</DialogPrimitive.Title>
            <div className="flex gap-1">
              {unread > 0 && <Button variant="ghost" size="sm" onClick={() => act.mutate('/notifications/read-all')}>Mark all read</Button>}
              <DialogPrimitive.Close asChild><Button variant="ghost" size="icon" aria-label="Close"><X className="size-4" /></Button></DialogPrimitive.Close>
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            <Load query={query}>
              {({ items }) => items.length === 0 ? (
                <Empty icon={Bell} title="No notifications yet">Reminders will appear here when they are due.</Empty>
              ) : (
                <ul className="space-y-2">
                  {items.map((n) => (
                    <li key={n._id} className={cn('rounded-2xl border border-line p-3', !n.readAt && 'bg-indigo/10')}>
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold">{n.title}</p>
                        <button type="button" className="cursor-pointer text-muted hover:text-ink" aria-label="Dismiss"
                          onClick={() => act.mutate(`/notifications/${n._id}/dismiss`)}><X className="size-3.5" /></button>
                      </div>
                      <p className="text-sm text-muted">{n.message}</p>
                      <p className="mt-1 text-xs text-muted">{relative(n.createdAt)}</p>
                      {n.reminderId && !n.actedAt && (
                        <div className="mt-2 flex gap-2">
                          {n.type === 'eye' ? (
                            <Button size="sm" onClick={() => { setOpen(false); startEyeBreak(); }}>Start break</Button>
                          ) : (
                            <Button size="sm" onClick={() => act.mutate(`/reminders/${n.reminderId}/complete`)}>Done</Button>
                          )}
                          <Button size="sm" variant="secondary" onClick={() => snooze.mutate(n.reminderId!)}>Snooze 10 min</Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Load>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function ThemeButton() {
  const { resolvedTheme, setTheme } = useTheme();
  const save = useAction<string>((theme) => put('/users/preferences', { theme }), { quiet: true });
  const toggle = () => {
    const next = resolvedTheme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    save.mutate(next);
  };
  return (
    <Button variant="secondary" size="icon" onClick={toggle} aria-label="Switch between dark and light theme">
      <Sun className="hidden size-4.5 dark:block" /><Moon className="size-4.5 dark:hidden" />
    </Button>
  );
}

function Header({ onMenu }: { onMenu: () => void }) {
  const { user } = useAuth();
  const now = useNow(10_000);
  const initials = user?.fullName.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-bg/75 px-4 py-3 backdrop-blur-xl sm:px-6">
      <Button variant="secondary" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu className="size-4.5" /></Button>
      <p className="hidden text-sm text-muted sm:block">
        {now && `${now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}, ${time(now)}`}
      </p>
      <div className="ml-auto flex items-center gap-2">
        <RioListener />
        <Button size="sm" className="h-10" aria-label="Ask Rio" onClick={() => window.dispatchEvent(new Event(RIO_WAKE))}>
          <Mic className="size-4" aria-hidden /><span className="hidden sm:inline">Ask Rio</span>
        </Button>
        <ThemeButton />
        <NotificationPanel />
        <Link href="/profile" className="gradient grid size-10 place-items-center rounded-full text-sm font-bold" aria-label={`Profile of ${user?.fullName}`}>
          {initials || <UserRound className="size-4" />}
        </Link>
      </div>
    </header>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [menu, setMenu] = useState(false);
  const { user, signOut } = useAuth();
  const path = usePathname();
  const { prefs } = usePreferences();
  const { setTheme } = useTheme();
  const resend = useAction<void>(() => post('/auth/resend-verification'));

  useEffect(() => {
    if (prefs?.theme) setTheme(prefs.theme);
  }, [prefs?.theme, setTheme]);

  const sidebar = (onNavigate?: () => void) => (
    <>
      <Brand />
      <div className="mt-6 flex-1 overflow-y-auto"><NavLinks onNavigate={onNavigate} /></div>
      <Button variant="ghost" className="justify-start" onClick={signOut}><LogOut className="size-4" />Sign out</Button>
    </>
  );

  return (
    <div className="lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface p-4 backdrop-blur-xl lg:flex">
        {sidebar()}
      </aside>
      <AnimatePresence>
        {menu && (
          <motion.div className="fixed inset-0 z-50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button type="button" className="absolute inset-0 bg-[#030616]/70" aria-label="Close menu" onClick={() => setMenu(false)} />
            <motion.aside className="relative flex h-full w-64 flex-col bg-solid p-4" initial={{ x: -260 }} animate={{ x: 0 }} exit={{ x: -260 }} transition={{ type: 'tween' }}>
              {sidebar(() => setMenu(false))}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="min-w-0 flex-1">
        <Header onMenu={() => setMenu(true)} />
        {user && !user.emailVerified && (
          <div className="flex flex-wrap items-center gap-2 border-b border-line bg-warn/10 px-4 py-2 text-sm sm:px-6">
            <MailWarning className="size-4 text-warn" aria-hidden />
            <span>Verify your email to secure your account.</span>
            <button type="button" className="cursor-pointer font-semibold underline" onClick={() => resend.mutate()}>Send the link again</button>
          </div>
        )}
        <motion.main key={path} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}
          className="mx-auto w-full max-w-7xl p-4 sm:p-6">
          {children}
        </motion.main>
      </div>
    </div>
  );
}
