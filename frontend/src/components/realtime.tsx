'use client';

/** Live reminders: WebSocket push with in-app, browser and spoken delivery. */
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { getAccessToken, post, refreshSession } from '@/lib/api';
import { usePreferences } from '@/lib/hooks';
import { speak } from '@/lib/speech';
import type { Notification as AppNotification } from '@/lib/types';
import { useEyeBreak } from './eye-break';

const WS_URL = process.env.NEXT_PUBLIC_WS_URL ?? 'ws://localhost:4000/ws';

interface Event {
  type: string;
  notification: AppNotification;
  channels: { browser: boolean; voice: boolean };
  language: 'en' | 'ta';
}

export function Realtime() {
  const queries = useQueryClient();
  const startEyeBreak = useEyeBreak();
  const { prefs } = usePreferences();
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retry = 1000;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    const onNotification = ({ notification, channels, language }: Event) => {
      const voice = prefsRef.current?.voice;
      toast(notification.title, {
        description: notification.message,
        duration: 30_000,
        action: notification.type === 'eye'
          ? { label: 'Start break', onClick: startEyeBreak }
          : notification.reminderId
            ? { label: 'Done', onClick: () => void post(`/reminders/${notification.reminderId}/complete`).then(() => queries.invalidateQueries()) }
            : undefined,
      });
      // The desktop app raises its own system notifications.
      if (channels.browser && !window.healthmate && 'Notification' in window && Notification.permission === 'granted') {
        new Notification(notification.title, { body: notification.message, tag: notification._id });
      }
      if (channels.voice && !voice?.muted) {
        speak(`${notification.title}. ${notification.message}`, language === 'ta' ? 'ta-IN' : 'en-IN', voice);
      }
    };

    const connect = () => {
      socket = new WebSocket(WS_URL);
      socket.onopen = () => socket!.send(JSON.stringify({ type: 'auth', token: getAccessToken() }));
      socket.onmessage = (message) => {
        const event = JSON.parse(message.data) as Event;
        if (event.type === 'ready') retry = 1000;
        if (event.type === 'notification') onNotification(event);
        if (event.type === 'notification' || event.type === 'notifications-changed') void queries.invalidateQueries();
      };
      socket.onclose = (close) => {
        if (stopped) return;
        timer = setTimeout(async () => {
          if (close.code === 4003) await refreshSession().catch(() => null);
          if (!stopped) connect();
        }, retry);
        retry = Math.min(retry * 2, 30_000);
      };
    };

    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, [queries, startEyeBreak]);

  return null;
}
