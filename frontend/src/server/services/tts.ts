/** Spoken replies through ElevenLabs. The API key stays on the server. */
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';

export type VoiceGender = 'female' | 'male';

interface Voice {
  voice_id: string;
  category?: string;
  labels?: { gender?: string };
}

const API = 'https://api.elevenlabs.io';
const picked = new Map<VoiceGender, string>();

async function call(path: string, init: RequestInit = {}) {
  let response: Response;
  try {
    response = await fetch(API + path, {
      ...init,
      headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, ...init.headers },
      signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
    });
  } catch {
    throw new AppError(503, 'The voice service is not reachable');
  }
  if (!response.ok) {
    logger.warn({ status: response.status, detail: (await response.text()).slice(0, 300) }, 'ElevenLabs request failed');
    throw new AppError(502, 'The voice service rejected the request');
  }
  return response;
}

/** The configured voice first, then the account's voices of that gender, those any plan may use leading. */
async function candidates(gender: VoiceGender): Promise<string[]> {
  const configured = gender === 'female' ? env.ELEVENLABS_FEMALE_VOICE_ID : env.ELEVENLABS_MALE_VOICE_ID;
  const known = picked.get(gender);
  if (known) return [known];
  const { voices } = (await (await call(`/v2/voices?page_size=100`)).json()) as { voices: Voice[] };
  // Free plans are refused "library" voices, so the built-in ones go first.
  const ids = voices
    .filter((v) => v.labels?.gender?.toLowerCase() === gender)
    .sort((a, b) => Number(b.category === 'premade') - Number(a.category === 'premade'))
    .map((v) => v.voice_id);
  const ordered = configured ? [configured, ...ids.filter((id) => id !== configured)] : ids;
  if (!ordered.length) throw new AppError(503, `No ${gender} voice in the ElevenLabs account`);
  return ordered;
}

/** Returns MP3 audio. */
export async function synthesize(text: string, gender: VoiceGender): Promise<ArrayBuffer> {
  if (!env.ELEVENLABS_API_KEY) throw new AppError(503, 'ElevenLabs is not configured (set ELEVENLABS_API_KEY)');
  let failure: unknown;
  // A voice can be refused for the plan or removed from the account, so try the next one.
  for (const id of (await candidates(gender)).slice(0, 3)) {
    try {
      const response = await call(`/v1/text-to-speech/${encodeURIComponent(id)}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, model_id: env.ELEVENLABS_MODEL }),
      });
      const audio = await response.arrayBuffer();
      picked.set(gender, id);
      return audio;
    } catch (err) {
      picked.delete(gender);
      failure = err;
    }
  }
  throw failure;
}
