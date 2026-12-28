'use client';

/** Voice output (SpeechSynthesis) and input (browser recognition, or Whisper via the backend). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchSpeech, request } from './api';

/** Fired with `true` while a microphone button holds speech recognition. */
export const MIC_EVENT = 'rio:mic';
const announceMic = (busy: boolean) => window.dispatchEvent(new CustomEvent(MIC_EVENT, { detail: busy }));

// Raised on every new or stopped utterance, so a slow download cannot talk over a newer one.
let turn = 0;
let player: HTMLAudioElement | null = null;

/** True while a reply is being read aloud, by either voice source. */
export const isSpeaking = () => (!!player && !player.paused) || !!window.speechSynthesis?.speaking;

export function stopSpeaking() {
  if (typeof window === 'undefined') return;
  turn++;
  player?.pause();
  player = null;
  window.speechSynthesis?.cancel();
}

interface SpeakOptions {
  gender?: 'female' | 'male';
  volume?: number;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
}

// Operating system voices do not declare a gender, so go by their usual names.
const VOICE_NAMES = {
  female: /female|zira|heera|neerja|pallavi|swara|aria|jenny|samantha|veena|susan|hazel/i,
  male: /\bmale|david|ravi|prabhat|valluvar|madhur|guy|mark|george|daniel|rishi/i,
};

/** A voice picked by name. Kept per browser, because each computer has different voices. */
const CHOSEN = 'hm_voice_name';
export const getChosenVoice = () => localStorage.getItem(CHOSEN) ?? '';
export const setChosenVoice = (name: string) => (name ? localStorage.setItem(CHOSEN, name) : localStorage.removeItem(CHOSEN));

// Neural voices sound far closer to a person than the older installed ones.
const quality = (voice: SpeechSynthesisVoice) => (/natural|neural/i.test(voice.name) ? 2 : /google/i.test(voice.name) ? 1 : 0);

/** The English and Tamil voices this browser offers, best sounding first. */
export function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const load = () => setVoices(synth.getVoices().filter((v) => /^(en|ta)/.test(v.lang)).sort((a, b) => quality(b) - quality(a)));
    load();
    synth.addEventListener('voiceschanged', load);
    return () => synth.removeEventListener('voiceschanged', load);
  }, []);
  return voices;
}

function speakWithBrowser(text: string, lang: string, options: SpeakOptions) {
  if (!window.speechSynthesis) return options.onEnd?.();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = lang;
  utterance.volume = options.volume ?? 1;
  utterance.rate = options.rate ?? 1;
  const voices = window.speechSynthesis.getVoices();
  // Best sounding first; among equals, the exact accent.
  const matching = voices
    .filter((v) => v.lang.startsWith(lang.slice(0, 2)))
    .sort((a, b) => quality(b) - quality(a) || Number(b.lang === lang) - Number(a.lang === lang));
  const chosen = matching.find((v) => v.name === getChosenVoice());
  const named = matching.filter((v) => VOICE_NAMES[options.gender ?? 'female'].test(v.name));
  utterance.voice = chosen ?? named[0] ?? matching[0] ?? null;
  utterance.onstart = () => options.onStart?.();
  utterance.onend = utterance.onerror = () => options.onEnd?.();
  window.speechSynthesis.speak(utterance);
}

/** Reads text aloud with the ElevenLabs voice, falling back to the computer's own. */
export function speak(text: string, lang: string, options: SpeakOptions = {}) {
  if (typeof window === 'undefined') return options.onEnd?.();
  stopSpeaking();
  const mine = turn;
  const fallback = () => {
    if (mine === turn) speakWithBrowser(text, lang, options);
  };
  void fetchSpeech(text, options.gender ?? 'female')
    .then(async (blob) => {
      if (mine !== turn) return;
      if (!blob) return fallback();
      const url = URL.createObjectURL(blob);
      const audio = (player = new Audio(url));
      audio.volume = options.volume ?? 1;
      audio.playbackRate = options.rate ?? 1;
      audio.onplay = () => options.onStart?.();
      audio.onended = audio.onerror = audio.onpause = () => {
        audio.onended = audio.onerror = audio.onpause = null;
        URL.revokeObjectURL(url);
        options.onEnd?.();
      };
      await audio.play();
    })
    .catch(fallback);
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

export const transcribe = (audio: Blob) =>
  request<{ text: string }>('/ai/voice/transcription', { method: 'POST', body: audio, headers: { 'Content-Type': audio.type } });

export type ListenState = 'idle' | 'listening' | 'transcribing';

export function useSpeechInput(options: {
  lang: 'en' | 'ta';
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
  // Whisper works out the language itself, including mixed Tamil and English.
  const useWhisper = options.whisperAvailable;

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
        const { data } = await transcribe(audio);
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
    announceMic(true);
    try {
      if (useWhisper) await listenWithWhisper();
      else listenWithBrowser();
    } catch (cause) {
      setState('idle');
      announceMic(false);
      setError((cause as Error).name === 'NotAllowedError' ? ERRORS['not-allowed']! : 'Could not start the microphone.');
    }
  }, [useWhisper, listenWithBrowser, listenWithWhisper]);

  // Hand the microphone back once this hook is done with it.
  const wasBusy = useRef(false);
  useEffect(() => {
    if (state !== 'idle') wasBusy.current = true;
    else if (wasBusy.current) {
      wasBusy.current = false;
      announceMic(false);
    }
  }, [state]);
  useEffect(() => () => {
    stopper.current?.(true);
    if (wasBusy.current) announceMic(false);
  }, []);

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
