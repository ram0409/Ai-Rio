'use client';

/** Listens on every signed-in page and answers when someone says "Rio". */
import { useQueryClient } from '@tanstack/react-query';
import { Ear, EarOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { api, post } from '@/lib/api';
import { usePreferences } from '@/lib/hooks';
import { recordRequest } from '@/lib/record';
import { isSpeaking, MIC_EVENT, speak, stopSpeaking, transcribe } from '@/lib/speech';
import type { ChatMessage } from '@/lib/types';
import { ASSISTANT_NAME, hasWakeWord } from '@/lib/wake-word';
import { useEyeBreak } from './eye-break';
import { RioOverlay, type RioView } from './rio-overlay';
import { Button } from './ui/button';

/** Sent with the conversation id so the assistant page can show the exchange in its chat. */
export const RIO_ANSWERED = 'rio:answered';

/** Opens Rio without the wake word. A string detail is a request that was already heard. */
export const RIO_WAKE = 'rio:wake';

const STORAGE = 'hm_wake_word';
/** After a reply, "yes" or a follow-up question needs no name for this long. */
const FOLLOW_UP_MS = 10_000;

interface Reply {
  conversationId: string;
  message: ChatMessage;
  clientAction: 'start_eye_break' | null;
  speech: { text: string; lang: string };
}

export function RioListener() {
  const queries = useQueryClient();
  const startEyeBreak = useEyeBreak();
  const { prefs } = usePreferences();
  const [enabled, setEnabled] = useState(false);
  const [supported, setSupported] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [view, setView] = useState<RioView | null>(null);
  /** What the microphone last picked up, so a missed name is visible. */
  const [lastHeard, setLastHeard] = useState('');
  const [problem, setProblem] = useState('');
  const latest = useRef({ prefs, startEyeBreak });
  latest.current = { prefs, startEyeBreak };
  // Lets the overlay's buttons answer the same way a spoken "yes" does.
  const answerRef = useRef<(heard: string) => void | Promise<void>>(() => {});
  const conversation = useRef<string | undefined>(undefined);
  const followUpUntil = useRef(0);
  const busy = useRef(false);
  /** Set while the Ask Rio button is recording. */
  const recording = useRef<AbortController | null>(null);

  useEffect(() => {
    // Electron has the API but no speech service behind it.
    const usable = !!(window.SpeechRecognition ?? window.webkitSpeechRecognition) && !window.healthmate;
    setSupported(usable);
    setEnabled(usable && localStorage.getItem(STORAGE) !== 'off');
  }, []);

  async function respond(heard: string) {
    const { prefs, startEyeBreak } = latest.current;
    busy.current = true;
    setView({ phase: 'thinking', question: heard, answer: '' });
    try {
      const { data } = await post<Reply>('/ai/voice/response', {
        transcript: heard, conversationId: conversation.current,
      });
      conversation.current = data.conversationId;
      const shown: RioView = {
        phase: 'answer',
        question: heard,
        answer: data.message.content,
        actionId: data.message.action?.status === 'pending' ? data.message._id : undefined,
      };
      setView(shown);
      window.dispatchEvent(new CustomEvent(RIO_ANSWERED, { detail: data.conversationId }));
      followUpUntil.current = Date.now() + FOLLOW_UP_MS;
      // Only move the overlay between phases while it still shows this answer.
      const phase = (next: RioView['phase']) =>
        setView((v) => (v?.answer === shown.answer && v.question === heard ? { ...v, phase: next } : v));
      if (!prefs?.voice.muted) {
        speak(data.speech.text, data.speech.lang, {
          ...prefs?.voice,
          onStart: () => phase('speaking'),
          onEnd: () => {
            followUpUntil.current = Date.now() + FOLLOW_UP_MS;
            phase('answer');
          },
        });
      }
      if (data.clientAction === 'start_eye_break') {
        setView(null);
        startEyeBreak();
      }
      await queries.invalidateQueries();
    } catch (error) {
      // A deleted conversation must not block the next call.
      conversation.current = undefined;
      setView(null);
      toast.error((error as Error).message);
    } finally {
      busy.current = false;
    }
  }

  answerRef.current = respond;

  useEffect(() => {
    if (!enabled) return;
    const Recognition = (window.SpeechRecognition ?? window.webkitSpeechRecognition)!;
    let recognition: InstanceType<typeof Recognition> | null = null;
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let paused = false;
    let delay = 500;

    // Records alongside the recogniser, so a call can be re-heard by Whisper, which understands
    // Tamil and Tanglish. Audio that is not a call is thrown away without being sent.
    let stream: MediaStream | null = null;
    let recorder: MediaRecorder | null = null;
    let chunks: Blob[] = [];

    function record() {
      if (!stream || stopped || paused) return;
      chunks = [];
      const own = chunks;
      recorder = new MediaRecorder(stream);
      recorder.ondataavailable = (event) => own.push(event.data);
      recorder.start();
    }

    /** Ends the current recording and starts the next. */
    function cut(): Promise<Blob | null> {
      const current = recorder;
      const own = chunks;
      if (!current || current.state !== 'recording') return Promise.resolve(null);
      return new Promise((done) => {
        current.onstop = () => done(new Blob(own, { type: current.mimeType || 'audio/webm' }));
        current.stop();
        record();
      });
    }

    async function prepare() {
      try {
        const status = await api<{ transcription: boolean }>('/ai/status');
        if (!status.transcription) return;
        const opened = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (stopped) return opened.getTracks().forEach((track) => track.stop());
        stream = opened;
        record();
      } catch {
        // The browser's own transcript is used instead.
      }
    }

    async function hear(browserText: string, audio: Promise<Blob | null>) {
      busy.current = true;
      setView({ phase: 'thinking', question: browserText, answer: '' });
      let text = browserText;
      try {
        const blob = await audio;
        if (blob?.size) text = (await transcribe(blob)).data.text || browserText;
      } catch {
        // Keep what the browser heard.
      }
      busy.current = false;
      await answerRef.current(text);
    }

    function listen() {
      if (stopped || paused) return;
      const current = new Recognition();
      recognition = current;
      current.lang = 'en-IN';
      current.continuous = true;
      // Partial results let the overlay open as soon as the name is heard.
      current.interimResults = true;
      current.onresult = (event) => {
        delay = 500;
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i]!;
          const heard = result[0]!.transcript.trim();
          // Ignore our own voice coming back through the speakers.
          if (!heard || busy.current || isSpeaking()) continue;
          setProblem('');
          setLastHeard(heard);
          const called = hasWakeWord(heard) || Date.now() < followUpUntil.current;
          if (!result.isFinal) {
            if (called) setView({ phase: 'listening', question: heard, answer: '' });
            continue;
          }
          const audio = cut();
          if (called) void hear(heard, audio);
        }
      };
      current.onerror = (event) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          stopped = true;
          setBlocked(true);
          setEnabled(false);
        } else if (event.error === 'network' || event.error === 'audio-capture') {
          setProblem(event.error === 'network' ? 'Speech service unreachable' : 'No microphone found');
          delay = Math.min(delay * 4, 30_000);
        }
      };
      // The browser ends a session after a while or after silence, so start another.
      current.onend = () => {
        if (recognition === current) timer = setTimeout(listen, delay);
      };
      try {
        current.start();
      } catch {
        timer = setTimeout(listen, delay);
      }
    }

    function release() {
      clearTimeout(timer);
      const current = recognition;
      recognition = null;
      current?.abort();
    }

    // Only one recognition can run at a time, so step aside for the microphone button.
    const onMic = (event: Event) => {
      const taken = (event as CustomEvent<boolean>).detail;
      if (taken === paused) return;
      paused = taken;
      release();
      void cut();
      if (paused) recorder?.stop();
      else record();
      if (!paused) timer = setTimeout(listen, delay);
    };
    window.addEventListener(MIC_EVENT, onMic);
    listen();
    void prepare();
    return () => {
      stopped = true;
      if (recorder?.state === 'recording') recorder.stop();
      stream?.getTracks().forEach((track) => track.stop());
      window.removeEventListener(MIC_EVENT, onMic);
      release();
    };
  }, [enabled, queries]);

  useEffect(() => {
    if (!lastHeard) return;
    const timer = setTimeout(() => setLastHeard(''), 4000);
    return () => clearTimeout(timer);
  }, [lastHeard]);

  // The Ask Rio button records the question itself, so it works even when the wake word is not heard.
  async function ask() {
    if (recording.current) return;
    const control = (recording.current = new AbortController());
    const show = (phase: RioView['phase'], answer: string) => setView({ phase, question: '', answer });
    stopSpeaking();
    busy.current = true;
    window.dispatchEvent(new CustomEvent(MIC_EVENT, { detail: true }));
    show('listening', 'Speak now.');
    let heard = '';
    try {
      const audio = await recordRequest(control.signal);
      if (control.signal.aborted) return;
      if (!audio) return show('answer', 'I heard no sound. Check which microphone your browser is using, or type below.');
      show('thinking', '');
      heard = (await transcribe(audio)).data.text;
      if (control.signal.aborted) return;
      if (!heard) show('answer', 'I could not make out any words. Try again, or type below.');
    } catch (error) {
      const name = (error as Error).name;
      show('answer', name === 'NotAllowedError' ? 'The microphone is blocked. Allow it in your browser, or type below.'
        : name === 'NotFoundError' ? 'No microphone was found. You can type below.'
        : (error as Error).message);
    } finally {
      recording.current = null;
      busy.current = false;
      window.dispatchEvent(new CustomEvent(MIC_EVENT, { detail: false }));
    }
    if (heard) await answerRef.current(heard);
  }
  const askRef = useRef(ask);
  askRef.current = ask;

  useEffect(() => {
    const onWake = (event: Event) => {
      const heard = (event as CustomEvent<string | undefined>).detail;
      if (!heard) return void askRef.current();
      stopSpeaking();
      void answerRef.current(heard);
    };
    window.addEventListener(RIO_WAKE, onWake);
    return () => {
      window.removeEventListener(RIO_WAKE, onWake);
      recording.current?.abort();
    };
  }, []);

  // Put the screen back once the conversation has gone quiet.
  useEffect(() => {
    if (!view || view.phase === 'speaking' || view.phase === 'thinking' || recording.current) return;
    const timer = setTimeout(() => setView(null), view.actionId || !view.question ? 3 * FOLLOW_UP_MS : FOLLOW_UP_MS);
    return () => clearTimeout(timer);
  }, [view]);


  const close = () => {
    recording.current?.abort();
    stopSpeaking();
    followUpUntil.current = 0;
    setView(null);
  };

  const toggle = () => {
    localStorage.setItem(STORAGE, enabled ? 'off' : 'on');
    setBlocked(false);
    setEnabled(!enabled);
  };
  const status = blocked ? 'Mic blocked' : !enabled ? 'Wake word off' : problem || (lastHeard ? `Heard: ${lastHeard}` : `Say “${ASSISTANT_NAME}”`);
  const label = blocked
    ? 'Microphone blocked. Allow it in the browser, then press to retry.'
    : enabled ? `Listening for “${ASSISTANT_NAME}”. Press to stop.` : `Press to let “${ASSISTANT_NAME}” listen.`;

  const overlay = (
    <RioOverlay view={view} onClose={close} onDecide={(answer) => { stopSpeaking(); void answerRef.current(answer); }}
      onType={(text) => { recording.current?.abort(); stopSpeaking(); void answerRef.current(text); }} />
  );
  if (!supported) return overlay;

  return (
    <>
    {overlay}
    <Button variant="secondary" size="sm" className="h-10" onClick={toggle} aria-pressed={enabled} aria-label={label} title={label}>
      {enabled ? <Ear className="size-4 text-good" aria-hidden /> : <EarOff className="size-4" aria-hidden />}
      <span className="hidden max-w-44 truncate md:inline">{status}</span>
    </Button>
    </>
  );
}
