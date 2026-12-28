'use client';

/** The full-screen view that opens when someone calls Rio. */
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { ASSISTANT_NAME } from '@/lib/wake-word';
import { RioSphere, type RioPhase } from './rio-sphere';
import { Button } from './ui/button';

export interface RioView {
  phase: RioPhase;
  question: string;
  answer: string;
  /** Set while a suggestion waits for yes or no. */
  actionId?: string;
}

const STATUS: Record<RioPhase, string> = {
  listening: 'Listening…',
  thinking: 'Thinking…',
  speaking: 'Speaking',
  answer: 'Ask me anything else',
};

export function RioOverlay({ view, onClose, onDecide, onType }: {
  view: RioView | null;
  onClose: () => void;
  onDecide: (answer: 'yes' | 'no') => void;
  onType: (text: string) => void;
}) {
  return (
    <DialogPrimitive.Root open={!!view} onOpenChange={(open) => !open && onClose()}>
      <DialogPrimitive.Portal>
        {/* Dark in both themes so the dots stay bright. */}
        <DialogPrimitive.Content aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-[radial-gradient(circle_at_50%_40%,#2a0f4a_0%,#0b0418_55%,#05020d_100%)] p-6 text-center text-white">
          {view && (
            <motion.div className="flex w-full max-w-2xl flex-col items-center gap-5"
              initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45, ease: 'easeOut' }}>
              <div className="relative grid w-[min(30rem,88vw,58dvh)] place-items-center">
                <RioSphere phase={view.phase} className="aspect-square w-full drop-shadow-[0_0_24px_rgba(192,80,255,0.55)]" />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-10">
                  <DialogPrimitive.Title className="font-display text-5xl font-semibold tracking-[0.2em] uppercase drop-shadow-[0_0_18px_rgba(0,0,0,0.9)]">
                    {ASSISTANT_NAME}
                  </DialogPrimitive.Title>
                  <p role="status" className="text-sm font-semibold text-white/75">{STATUS[view.phase]}</p>
                </div>
              </div>
              {view.question && <p className="text-sm text-white/60">“{view.question}”</p>}
              <p aria-live="polite" className="font-display max-h-[22dvh] overflow-y-auto text-xl leading-snug sm:text-2xl">{view.answer}</p>
              {view.actionId && (
                <div className="flex gap-3">
                  <Button onClick={() => onDecide('yes')}>Save</Button>
                  <Button variant="secondary" onClick={() => onDecide('no')}>Cancel</Button>
                </div>
              )}
              <form className="flex w-full max-w-md gap-2" onSubmit={(e) => {
                e.preventDefault();
                const input = e.currentTarget.elements.namedItem('ask') as HTMLInputElement;
                if (input.value.trim()) onType(input.value.trim());
                input.value = '';
              }}>
                <input name="ask" aria-label="Type your question" placeholder="Or type your question" maxLength={1000} autoComplete="off"
                  className="min-w-0 flex-1 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-sm placeholder:text-white/50" />
                <Button type="submit">Send</Button>
              </form>
            </motion.div>
          )}
          <DialogPrimitive.Close asChild>
            <button type="button" aria-label="Close" className="absolute top-4 right-4 cursor-pointer rounded-full border border-white/20 p-3 hover:bg-white/10">
              <X className="size-5" />
            </button>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
