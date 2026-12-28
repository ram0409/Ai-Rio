'use client';

/** The on-screen card for a reminder that is also read aloud. */
import { motion } from 'framer-motion';
import { BellRing, Volume2, X } from 'lucide-react';
import type { Notification as AppNotification } from '@/lib/types';
import { Button } from './ui/button';

export function VoiceAlert({ notification, speaking, waiting, onPlay, onDone, onSnooze, onStartBreak, onClose }: {
  notification: AppNotification;
  speaking: boolean;
  /** Alerts queued behind this one. */
  waiting: number;
  onPlay: () => void;
  onDone?: () => void;
  onSnooze?: () => void;
  onStartBreak?: () => void;
  onClose: () => void;
}) {
  return (
    <motion.div role="alert" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
      className="fixed right-4 bottom-4 z-40 w-[min(24rem,calc(100vw-2rem))] rounded-3xl border border-indigo/50 bg-solid p-4 shadow-2xl shadow-indigo/30">
      <div className="flex items-start gap-3">
        <span className="gradient relative grid size-11 shrink-0 place-items-center rounded-full">
          {speaking && <span className="absolute inset-0 animate-ping rounded-full bg-indigo/60" aria-hidden />}
          {speaking ? <Volume2 className="relative size-5" aria-hidden /> : <BellRing className="size-5" aria-hidden />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-muted">{speaking ? 'Rio is speaking' : 'Reminder'}{waiting > 0 && ` · ${waiting} more`}</p>
          <p className="font-display text-lg font-semibold">{notification.title}</p>
          {notification.message && <p className="text-sm text-muted">{notification.message}</p>}
        </div>
        <Button variant="ghost" size="icon" aria-label="Close alert" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {onStartBreak && <Button size="sm" onClick={onStartBreak}>Start break</Button>}
        {onDone && <Button size="sm" onClick={onDone}>Done</Button>}
        {onSnooze && <Button size="sm" variant="secondary" onClick={onSnooze}>Snooze 10 min</Button>}
        <Button size="sm" variant="secondary" onClick={onPlay}><Volume2 className="size-4" />Play voice</Button>
      </div>
    </motion.div>
  );
}
