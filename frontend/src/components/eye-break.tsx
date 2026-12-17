'use client';

/** Full-screen 20-20-20 break. Available from anywhere through useEyeBreak(). */
import { motion } from 'framer-motion';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { post } from '@/lib/api';
import { useAction, usePreferences } from '@/lib/hooks';
import { stopSpeaking } from '@/lib/speech';
import { Button } from './ui/button';

const Context = createContext<() => void>(() => {});
export const useEyeBreak = () => useContext(Context);

function Overlay({ onClose }: { onClose: () => void }) {
  const { prefs } = usePreferences();
  const total = prefs?.eyeCare.durationSeconds ?? 20;
  const [left, setLeft] = useState(total);
  const logged = useRef(false);
  const log = useAction<{ status: string; durationSeconds: number; snoozeMinutes?: number }>(
    (body) => post('/eye-care/break', body),
    { quiet: true },
  );

  const finish = useCallback(
    (status: 'completed' | 'skipped' | 'snoozed') => {
      if (logged.current) return;
      logged.current = true;
      log.mutate({ status, durationSeconds: status === 'completed' ? total : total - left, ...(status === 'snoozed' && { snoozeMinutes: 5 }) });
      if (status !== 'completed') onClose();
    },
    [log, total, left, onClose],
  );

  useEffect(() => {
    if (left <= 0) return finish('completed');
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left, finish]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && (left > 0 ? finish('skipped') : onClose());
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stopSpeaking();
    };
  }, [left, finish, onClose]);

  const done = left <= 0;
  return (
    <motion.div
      role="dialog" aria-modal="true" aria-label="Eye break"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex flex-col items-center justify-center gap-8 bg-[#04071a]/96 px-6 text-center text-[#edefff]"
    >
      {/* A slowly receding point gives the eyes something to follow into the distance. */}
      <div className="relative grid size-64 place-items-center">
        {[0, 1, 2].map((ring) => (
          <motion.span key={ring} className="absolute rounded-full border border-[#7c7ff5]/45"
            style={{ inset: 0 }}
            animate={done ? { scale: 1, opacity: 0.3 } : { scale: [1, 0.15], opacity: [0, 0.9, 0] }}
            transition={{ duration: 6, repeat: done ? 0 : Infinity, delay: ring * 2, ease: 'linear' }} />
        ))}
        <span className="font-display text-7xl font-semibold tabular-nums" aria-live="off">{done ? '✓' : left}</span>
      </div>
      <div aria-live="polite">
        <h2 className="text-2xl font-semibold">{done ? 'Nicely done' : 'Look at something 20 feet away'}</h2>
        <p className="mt-2 text-[#a1a9d0]">
          {done
            ? 'Your eye break is recorded.'
            : prefs?.eyeCare.blinkReminder ? 'Blink slowly a few times and let your shoulders drop.' : 'Let your eyes rest.'}
        </p>
      </div>
      <div className="flex gap-3">
        {done ? (
          <Button autoFocus onClick={onClose}>Back to work</Button>
        ) : (
          <>
            <Button variant="secondary" className="border-white/20 bg-white/10 text-white" onClick={() => finish('snoozed')}>Remind me in 5 minutes</Button>
            <Button variant="ghost" className="text-[#a1a9d0]" onClick={() => finish('skipped')}>Skip</Button>
          </>
        )}
      </div>
    </motion.div>
  );
}

export function EyeBreakProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const start = useCallback(() => setOpen(true), []);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Context.Provider value={start}>
      {children}
      {open && <Overlay onClose={close} />}
    </Context.Provider>
  );
}
