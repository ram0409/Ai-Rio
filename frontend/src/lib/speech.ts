'use client';

/** Voice output (SpeechSynthesis) and input (browser recognition, or Whisper via the backend). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { request } from './api';

export function stopSpeaking() {
  if (typeof window !== 'undefined') window.speechSynthesis?.cancel();
}

export function speak(
  text: string,
  lang: string,
  options: { volume?: number; rate?: number; onStart?: () => void; onEnd?: () => void } = {},
) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return options.onEnd?.();
  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.volume = options.volume ?? 1;
  utterance.rate = options.rate ?? 1;
  const voices = window.speechSynthesis.getVoices();
  utterance.voice = voices.find((v) => v.lang === lang) ?? voices.find((v) => v.lang.startsWith(lang.slice(0, 2))) ?? null;
  utterance.onstart = () => options.onStart?.();
  utterance.onend = utterance.onerror = () => options.onEnd?.();
  window.speechSynthesis.speak(utterance);
}

/** True when the OS has a voice for this language (Tamil often needs installing). */
export function useHasVoice(lang: string) {
  const [has, setHas] = useState(true);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return setHas(false);
    const check = () => {
      const voices = synth.getVoices();
      if (voices.length) setHas(voices.some((v) => v.lang.startsWith(lang.slice(0, 2))));
    };
    check();
    synth.addEventListener('voiceschanged', check);
    return () => synth.removeEventListener('voiceschanged', check);
  }, [lang]);
  return has;
}

const ERRORS: Record<string, string> = {
  'not-allowed': 'Microphone access is blocked. Allow it in your browser’s site settings.',
  'service-not-allowed': 'Speech recognition is not allowed here.',
  'audio-capture': 'No microphone was found.',
  'no-speech': 'I didn’t hear anything. Try again.',
  network: 'Browser speech recognition needs an internet connection. Whisper in Settings works offline.',
};

export type ListenState = 'idle' | 'listening' | 'transcribing';

export function useSpeechInput(options: {
  lang: 'en' | 'ta';
  engine: 'browser' | 'whisper';
  whisperAvailable: boolean;
  onText: (text: string) => void;
}) {
  const [state, setState] = useState<ListenState>('idle');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const stopper = useRef<((discard?: boolean) => void) | null>(null);
  const onText = useRef(options.onText);
  onText.current = options.onText;

  const Recognition =
    typeof window !== 'undefined' ? (window.SpeechRecognition ?? window.webkitSpeechRecognition) : undefined;
  // Electron has the API but no speech service behind it.
  const browserUsable = !!Recognition && !(typeof window !== 'undefined' && window.healthmate);
  const useWhisper = options.whisperAvailable && (options.engine === 'whisper' || !browserUsable);

  const listenWithBrowser = useCallback(() => {
    const recognition = new Recognition!();
    recognition.lang = options.lang === 'ta' ? 'ta-IN' : 'en-IN';
    recognition.interimResults = true;
    let final = '';
    let discarded = false;
    recognition.onresult = (event) => {
      let partial = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]!;
        if (result.isFinal) final += result[0]!.transcript;
        else partial += result[0]!.transcript;
      }
      setInterim(final + partial);
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted') setError(ERRORS[event.error] ?? 'Speech recognition failed.');
    };
    recognition.onend = () => {
      setState('idle');
      setInterim('');
      stopper.current = null;
      if (!discarded && final.trim()) onText.current(final.trim());
    };
    stopper.current = (discard) => {
      discarded = !!discard;
      if (discard) recognition.abort();
      else recognition.stop();
    };
    recognition.start();
    setState('listening');
  }, [Recognition, options.lang]);

  const listenWithWhisper = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    let discarded = false;
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = async () => {
      stream.getTracks().forEach((track) => track.stop());
      clearTimeout(limit);
      stopper.current = null;
      if (discarded) return setState('idle');
      setState('transcribing');
      try {
        const audio = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        const { data } = await request<{ text: string }>(`/ai/voice/transcription?language=${options.lang}`, {
          method: 'POST',
          body: audio,
          headers: { 'Content-Type': audio.type },
        });
        if (data.text) onText.current(data.text);
        else setError(ERRORS['no-speech']!);
      } catch (cause) {
        setError((cause as Error).message);
      } finally {
        setState('idle');
      }
    };
    const limit = setTimeout(() => recorder.state === 'recording' && recorder.stop(), 60_000);
    stopper.current = (discard) => {
      discarded = !!discard;
      if (recorder.state === 'recording') recorder.stop();
    };
    recorder.start();
    setState('listening');
  }, [options.lang]);

  const start = useCallback(async () => {
    setError('');
    stopSpeaking();
    try {
      if (useWhisper) await listenWithWhisper();
      else listenWithBrowser();
    } catch (cause) {
      setState('idle');
      setError((cause as Error).name === 'NotAllowedError' ? ERRORS['not-allowed']! : 'Could not start the microphone.');
    }
  }, [useWhisper, listenWithBrowser, listenWithWhisper]);

  useEffect(() => () => stopper.current?.(true), []);

  return {
    state,
    interim,
    error,
    supported: browserUsable || options.whisperAvailable,
    start,
    stop: () => stopper.current?.(),
    cancel: () => stopper.current?.(true),
  };
}
