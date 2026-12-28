'use client';

/** Live reminders: WebSocket push with in-app, browser and spoken delivery. */
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useEffect, useRef, useState } from 'react';
import { getAccessToken, post, refreshSession } from '@/lib/api';
import { usePreferences } from '@/lib/hooks';
import { speak, stopSpeaking } from '@/lib/speech';
import type { Notification as AppNotification } from '@/lib/types';
import { useEyeBreak } from './eye-break';
import { VoiceAlert } from './voice-alert';

const wsUrl = () =>
  process.env.NEXT_PUBLIC_WS_URL || `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;

/** Lets a settings screen preview an alert without waiting for a reminder. */
export const TEST_ALERT = 'rio:test-alert';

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
  const [alerts, setAlerts] = useState<Event[]>([]);
  const [speaking, setSpeaking] = useState(false);

  const announce = useRef(({ notification, language }: Event) => {
    const voice = prefsRef.current?.voice;
    speak(`${notification.title}. ${notification.message}`, language === 'ta' ? 'ta-IN' : 'en-IN', {
      ...voice,
      onStart: () => setSpeaking(true),
      onEnd: () => setSpeaking(false),
    });
  }).current;

  const receive = useRef((event: Event) => {
    setAlerts((list) => [...list.filter((a) => a.notification._id !== event.notification._id), event].slice(-5));
    if (event.channels.voice && !prefsRef.current?.voice.muted) announce(event);
    // The desktop app raises its own system notifications.
    const { notification } = event;
    if (event.channels.browser && !window.healthmate && 'Notification' in window && Notification.permission === 'granted') {
      new Notification(notification.title, { body: notification.message, tag: notification._id });
    }
  }).current;

  useEffect(() => {
    const onTest = () => receive({
      type: 'notification',
      notification: { _id: 'test', type: 'custom', title: 'Time to drink water', message: 'This is a test alert from Rio.' } as AppNotification,
      channels: { browser: false, voice: true },
      language: 'en',
    });
    window.addEventListener(TEST_ALERT, onTest);
    return () => window.removeEventListener(TEST_ALERT, onTest);
  }, [receive]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let retry = 1000;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;

    const connect = () => {
      socket = new WebSocket(wsUrl());
      socket.onopen = () => socket!.send(JSON.stringify({ type: 'auth', token: getAccessToken() }));
      socket.onmessage = (message) => {
        const event = JSON.parse(message.data) as Event;
        if (event.type === 'ready') retry = 1000;
        if (event.type === 'notification') receive(event);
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
  }, [queries, receive]);

  const current = alerts[0];
  if (!current) return null;
  const { notification } = current;
  const close = () => {
    stopSpeaking();
    setSpeaking(false);
    setAlerts((list) => list.slice(1));
  };
  const act = (path: string, body?: unknown) => () => {
    close();
    void post(path, body).then(() => queries.invalidateQueries()).catch((error) => toast.error((error as Error).message));
  };
  const reminder = notification.reminderId && `/reminders/${notification.reminderId}`;

  return (
    <VoiceAlert key={notification._id} notification={notification} speaking={speaking} waiting={alerts.length - 1}
      onPlay={() => announce(current)} onClose={close}
      onStartBreak={notification.type === 'eye' ? () => { close(); startEyeBreak(); } : undefined}
      onDone={reminder && notification.type !== 'eye' ? act(`${reminder}/complete`) : undefined}
      onSnooze={reminder ? act(`${reminder}/snooze`, { minutes: 10 }) : undefined} />
  );
}
