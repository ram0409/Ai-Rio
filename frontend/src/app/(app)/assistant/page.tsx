'use client';

import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, History, Mic, Plus, Send, Square, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useEyeBreak } from '@/components/eye-break';
import { Orb, type OrbState } from '@/components/orb';
import { RIO_ANSWERED, RIO_WAKE } from '@/components/rio-listener';
import { Button } from '@/components/ui/button';
import { Modal, Select } from '@/components/ui/form';
import { Badge, Empty, Load } from '@/components/ui/layout';
import { api, del, post } from '@/lib/api';
import { dateTime, time } from '@/lib/format';
import { useAction, useApi, usePreferences } from '@/lib/hooks';
import { speak, stopSpeaking, useHasVoice, useSpeechInput } from '@/lib/speech';
import type { ChatMessage, Page } from '@/lib/types';
import { cn } from '@/lib/utils';
import { hasWakeWord } from '@/lib/wake-word';

interface AIStatus {
  provider: string;
  model: string;
  available: boolean;
  modelInstalled: boolean;
  transcription: boolean;
}

interface Reply {
  conversationId: string;
  userMessage: ChatMessage;
  message: ChatMessage;
  clientAction: 'start_eye_break' | null;
  speech: { text: string; lang: string };
}

const EXAMPLES = {
  en: ['Remind me to drink water', 'How long have I been working?', 'Give me today’s health summary', 'I drank 250 ml of water'],
  ta: ['30 நிமிடத்தில் தண்ணீர் குடிக்க நினைவூட்டு', 'எவ்வளவு நேரம் வேலை செய்தேன்?', 'இன்றைய உடல்நல சுருக்கம்', '250 மிலி தண்ணீர் குடித்தேன்'],
};

interface Conversation {
  _id: string;
  title: string;
  lastMessageAt: string;
}

function HistoryDialog({ open, onOpenChange, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; onPick: (id: string | null) => void }) {
  const query = useApi<Page<Conversation>>('/ai/conversations?limit=50', { enabled: open });
  const remove = useAction<string>((path) => del(path));
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Conversations">
      <Load query={query}>
        {({ items }) => items.length === 0 ? <Empty icon={History} title="No conversations yet" /> : (
          <>
            <ul className="divide-y divide-line">
              {items.map((c) => (
                <li key={c._id} className="flex items-center gap-2 py-2">
                  <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => { onPick(c._id); onOpenChange(false); }}>
                    <span className="block truncate text-sm font-semibold">{c.title}</span>
                    <span className="text-xs text-muted">{dateTime(c.lastMessageAt)}</span>
                  </button>
                  <Button variant="ghost" size="icon" aria-label={`Delete ${c.title}`}
                    onClick={() => { remove.mutate(`/ai/conversations/${c._id}`); onPick(null); }}><Trash2 className="size-4" /></Button>
                </li>
              ))}
            </ul>
            <Button variant="danger" size="sm" className="mt-4" onClick={() => { remove.mutate('/ai/conversations'); onPick(null); }}>Delete all</Button>
          </>
        )}
      </Load>
    </Modal>
  );
}

export default function AssistantPage() {
  const queries = useQueryClient();
  const { prefs, update } = usePreferences();
  const status = useApi<AIStatus>('/ai/status');
  const startEyeBreak = useEyeBreak();

  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);

  const lang = prefs?.language ?? 'en';
  const voice = prefs?.voice;
  const hasVoice = useHasVoice(lang === 'ta' ? 'ta-IN' : 'en-IN');

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
  }, [messages, thinking]);
  useEffect(() => stopSpeaking, []);

  async function open(id: string | null) {
    stopSpeaking();
    setConversationId(id);
    setMessages([]);
    if (!id) return;
    try {
      setMessages(await api<ChatMessage[]>(`/ai/conversations/${id}/messages`));
    } catch (error) {
      toast.error((error as Error).message);
    }
  }

  async function send(text: string, source: 'text' | 'voice') {
    const content = text.trim();
    if (!content || thinking) return;
    stopSpeaking();
    setDraft('');
    setThinking(true);
    const temporary: ChatMessage = { _id: 'pending', role: 'user', content, createdAt: new Date().toISOString() };
    setMessages((m) => [...m, temporary]);
    try {
      const shared = { conversationId: conversationId ?? undefined };
      const { data } = source === 'voice'
        ? await post<Reply>('/ai/voice/response', { transcript: content, ...shared })
        : await post<Reply>('/ai/chat', { message: content, ...shared });
      setConversationId(data.conversationId);
      // Reload so an earlier proposal confirmed by voice shows its new status.
      setMessages(await api<ChatMessage[]>(`/ai/conversations/${data.conversationId}/messages`));
      if (voice && !voice.muted && (voice.autoSpeak || source === 'voice')) {
        speak(data.speech.text, data.speech.lang, { ...voice, onStart: () => setSpeaking(true), onEnd: () => setSpeaking(false) });
      }
      if (data.clientAction === 'start_eye_break') startEyeBreak();
      await queries.invalidateQueries();
    } catch (error) {
      setMessages((m) => m.filter((x) => x._id !== 'pending'));
      setDraft(content);
      toast.error((error as Error).message);
    } finally {
      setThinking(false);
    }
  }

  const mic = useSpeechInput({
    lang,
    whisperAvailable: !!status.data?.transcription,
    // Calling Rio by name opens the animated view, the same as the wake word.
    onText: (text) => {
      if (hasWakeWord(text)) window.dispatchEvent(new CustomEvent(RIO_WAKE, { detail: text }));
      else void send(text, 'voice');
    },
  });

  // Show what was asked through the wake word in this chat too.
  useEffect(() => {
    const onAnswered = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      setConversationId(id);
      void api<ChatMessage[]>(`/ai/conversations/${id}/messages`).then(setMessages).catch(() => {});
    };
    window.addEventListener(RIO_ANSWERED, onAnswered);
    return () => window.removeEventListener(RIO_ANSWERED, onAnswered);
  }, []);

  const decide = useAction<{ id: string; decision: 'confirm' | 'reject' }, ChatMessage>(
    ({ id, decision }) => post(`/ai/actions/${id}`, { decision }),
    { onSuccess: (updated) => setMessages((m) => m.map((x) => (x._id === updated._id ? updated : x))) },
  );

  const state: OrbState = mic.state === 'listening' ? 'listening' : thinking || mic.state === 'transcribing' ? 'thinking' : speaking ? 'speaking' : 'idle';
  const caption = {
    listening: mic.interim || 'Listening…',
    thinking: mic.state === 'transcribing' ? 'Transcribing…' : 'Thinking…',
    speaking: 'Speaking',
    idle: mic.supported ? 'Say “Rio” or press the microphone' : 'Voice input is not available here. Type below.',
  }[state];

  return (
    <div className="grid gap-4 lg:h-[calc(100dvh-7.5rem)] lg:grid-cols-[22rem_1fr]">
      <section className="glass flex flex-col items-center justify-between gap-6 rounded-3xl p-6 text-center">
        <div className="w-full">
          <h1 className="text-xl font-semibold">Rio</h1>
          <p className="text-xs text-muted">Wellness guidance only, not medical advice.</p>
        </div>

        <Orb state={state} size={190} />
        <p aria-live="polite" className="min-h-10 text-sm text-muted">{caption}</p>
        {mic.error && <p role="alert" className="text-sm text-danger">{mic.error}</p>}

        <div className="flex items-center gap-3">
          {speaking && (
            <Button variant="secondary" size="icon" className="size-12" aria-label="Stop speaking" onClick={() => { stopSpeaking(); setSpeaking(false); }}>
              <Square className="size-4" />
            </Button>
          )}
          <button type="button" disabled={!mic.supported || thinking || mic.state === 'transcribing'}
            onClick={() => { setSpeaking(false); if (mic.state === 'listening') mic.stop(); else void mic.start(); }}
            aria-label={mic.state === 'listening' ? 'Stop listening' : 'Start listening'}
            className={cn('grid size-18 cursor-pointer place-items-center rounded-full transition disabled:opacity-40',
              mic.state === 'listening' ? 'bg-danger text-white ring-8 ring-danger/25' : 'gradient shadow-xl shadow-indigo/40 hover:scale-105')}>
            {mic.state === 'listening' ? <Square className="size-6" /> : <Mic className="size-7" />}
          </button>
          {mic.state === 'listening' && (
            <Button variant="secondary" size="icon" className="size-12" aria-label="Cancel" onClick={mic.cancel}><X className="size-4" /></Button>
          )}
        </div>

        <div className="w-full space-y-3 text-left">
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" aria-label={voice?.muted ? 'Unmute replies' : 'Mute replies'} aria-pressed={voice?.muted}
              onClick={() => { stopSpeaking(); setSpeaking(false); update.mutate({ voice: { muted: !voice?.muted } }); }}>
              {voice?.muted ? <VolumeX className="size-4.5" /> : <Volume2 className="size-4.5" />}
            </Button>
            <input type="range" min={0} max={1} step={0.1} aria-label="Reply volume" className="flex-1 accent-(--indigo)"
              key={voice?.volume} defaultValue={voice?.volume ?? 0.9} disabled={voice?.muted}
              onPointerUp={(e) => update.mutate({ voice: { volume: Number(e.currentTarget.value) } })}
              onKeyUp={(e) => update.mutate({ voice: { volume: Number(e.currentTarget.value) } })} />
          </div>
          <Select aria-label="Voice" value={voice?.gender ?? 'female'} onChange={(e) => update.mutate({ voice: { gender: e.target.value } })}>
            <option value="female">Female voice</option>
            <option value="male">Male voice</option>
          </Select>
          {!hasVoice && <p className="text-xs text-warn">No {lang === 'ta' ? 'Tamil' : 'English'} voice is installed on this device, so replies may not be read aloud.</p>}
        </div>
      </section>

      <section className="glass flex min-h-[32rem] flex-col rounded-3xl lg:min-h-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
          {status.data && (status.data.available && status.data.modelInstalled
            ? <Badge tone="good">Model ready: {status.data.model}</Badge>
            : <Badge tone="warn">{status.data.available ? `${status.data.model} is not installed` : 'AI model offline'}</Badge>)}
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" onClick={() => setHistoryOpen(true)}><History className="size-4" />History</Button>
            <Button variant="secondary" size="sm" onClick={() => void open(null)}><Plus className="size-4" />New</Button>
          </div>
        </div>

        {status.data && !(status.data.available && status.data.modelInstalled) && (
          <p className="border-b border-line bg-warn/10 px-4 py-2 text-sm">
            {status.data.available && status.data.provider === 'ollama'
              ? <>Run <code className="font-semibold">ollama pull {status.data.model}</code> for open questions. </>
              : 'Start your AI service for open questions. '}
            Reminders, water logging, working time and summaries work without it.
          </p>
        )}

        <div ref={list} className="flex-1 space-y-3 overflow-y-auto p-4" role="log" aria-label="Conversation">
          {messages.length === 0 && !thinking && (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <p className="font-display text-lg font-semibold">What can I do for you?</p>
              <div className="flex max-w-md flex-wrap justify-center gap-2">
                {EXAMPLES[lang].map((example) => (
                  <button key={example} type="button" onClick={() => void send(example, 'text')}
                    className="cursor-pointer rounded-full border border-line bg-raised px-4 py-2 text-sm hover:border-indigo/60">
                    {example}
                  </button>
                ))}
              </div>
            </div>
          )}
          <AnimatePresence initial={false}>
            {messages.map((m) => (
              <motion.div key={m._id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                className={cn('flex', m.role === 'user' && 'justify-end')}>
                <div className={cn('max-w-[85%] rounded-2xl px-4 py-2.5', m.role === 'user' ? 'gradient rounded-br-md' : 'rounded-bl-md bg-raised')}>
                  <p className="text-sm whitespace-pre-wrap">{m.content}</p>
                  {m.action && (
                    <div className="mt-2 rounded-xl border border-line bg-solid p-3 text-ink">
                      <p className="text-sm font-semibold">{m.action.summary}</p>
                      {m.action.status === 'pending' ? (
                        <div className="mt-2 flex gap-2">
                          <Button size="sm" loading={decide.isPending} onClick={() => decide.mutate({ id: m._id, decision: 'confirm' })}><Check className="size-4" />Save</Button>
                          <Button size="sm" variant="secondary" onClick={() => decide.mutate({ id: m._id, decision: 'reject' })}>Cancel</Button>
                        </div>
                      ) : (
                        <p className={cn('mt-1 text-xs font-semibold', m.action.status === 'confirmed' ? 'text-good' : 'text-muted')}>
                          {m.action.status === 'confirmed' ? 'Saved' : 'Cancelled'}
                        </p>
                      )}
                    </div>
                  )}
                  <p className={cn('mt-1 text-[0.7rem]', m.role === 'user' ? 'text-white/75' : 'text-muted')}>{time(m.createdAt)}</p>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {thinking && (
            <div className="flex w-fit gap-1.5 rounded-2xl rounded-bl-md bg-raised px-4 py-4" role="status" aria-label="Rio is thinking">
              {[0, 1, 2].map((dot) => (
                <motion.span key={dot} className="size-2 rounded-full bg-indigo"
                  animate={{ y: [0, -5, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: dot * 0.15 }} />
              ))}
            </div>
          )}
        </div>

        <form className="flex gap-2 border-t border-line p-3" onSubmit={(e) => { e.preventDefault(); void send(draft, 'text'); }}>
          <input className="field" value={draft} maxLength={1000} onChange={(e) => setDraft(e.target.value)}
            aria-label="Message" placeholder={lang === 'ta' ? 'இங்கே தட்டச்சு செய்யுங்கள்' : 'Type a message'} />
          <Button type="submit" size="icon" className="size-11" disabled={!draft.trim() || thinking} aria-label="Send"><Send className="size-4" /></Button>
        </form>
      </section>

      <HistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} onPick={(id) => void open(id)} />
    </div>
  );
}
