import { z } from 'zod';
import { env } from '../config/env';
import { idParams, language, objectId, pageQuery, paginate } from '../http/common';
import { rateLimiter } from '../http/rate-limit';
import { route } from '../http/route';
import { AppError, notFound } from '../lib/errors';
import { Conversation, ConversationMessage } from '../models/index';
import { handleMessage, resolveAction } from '../services/ai/assistant';
import { getProvider } from '../services/ai/provider';
import { getPreferences } from '../services/stats';
import { synthesize } from '../services/tts';

const limiter = rateLimiter({
  windowMs: 60_000,
  limit: env.isTest ? 1000 : 30,
  message: 'Too many requests. Wait a moment.',
});

/** A Whisper server if one is configured, otherwise Groq's when there is a key. */
function transcriber(): { url: string; model: string; key: string } | null {
  if (env.WHISPER_URL) return { url: `${env.WHISPER_URL}/v1/audio/transcriptions`, model: env.WHISPER_MODEL, key: '' };
  if (env.isTest || !env.GROQ_API_KEY) return null;
  return { url: `${env.GROQ_BASE_URL}/audio/transcriptions`, model: env.GROQ_WHISPER_MODEL, key: env.GROQ_API_KEY };
}

// Shows Whisper the words and spelling to expect, so mixed speech is not forced into one language.
const SPEECH_HINT = 'Rio, naan 250 ml thanni kudichen. Enaku 5 manikku remind pannu. How long have I been working? ரியோ, தண்ணீர்.';

interface Transcription {
  text?: string;
  segments?: { text: string; no_speech_prob?: number; avg_logprob?: number }[];
}

// Whisper makes these up when given silence or noise.
const INVENTED = /^(?:(?:thank you(?: for watching)?|thanks for watching|(?:please )?subscribe(?: to (?:the|my) channel)?|you|bye)[.!\s]*$|.*(?:amara\.org|subtitles by))/i;

/** The words actually spoken, or "" when the recording held no clear speech. */
export function spokenText(result: Transcription): string {
  const said = result.segments
    ? result.segments.filter((s) => (s.no_speech_prob ?? 0) < 0.5 && (s.avg_logprob ?? 0) > -1).map((s) => s.text).join('')
    : (result.text ?? '');
  return INVENTED.test(said.trim()) ? '' : said.trim();
}

const text = z.string().trim().min(1).max(1000);
const conversation = { conversationId: objectId.optional(), language: language.optional() };

export const aiRoutes = [
  route('post', '/ai/chat', {
    tag: 'AI', summary: 'Send a text message', limiter,
    body: z.object({ message: text, ...conversation }),
  }, async ({ userId, body }) => ({
    data: await handleMessage(userId, { text: body.message, source: 'text', conversationId: body.conversationId, language: body.language }),
  })),

  route('post', '/ai/voice/response', {
    tag: 'AI', summary: 'Answer a spoken request (transcript in, speakable reply out)', limiter,
    body: z.object({ transcript: text, ...conversation }),
  }, async ({ userId, body }) => ({
    data: await handleMessage(userId, { text: body.transcript, source: 'voice', conversationId: body.conversationId, language: body.language }),
  })),

  route('post', '/ai/voice/transcription', {
    tag: 'AI', summary: 'Speech to text with Whisper. Send the audio as the raw request body; it is not stored.',
    query: z.object({ language: language.optional() }),
    limiter,
    rawBody: { limit: 10 * 1024 * 1024 },
  }, async ({ request, rawBody, query }) => {
    const service = transcriber();
    if (!service) throw new AppError(503, 'Speech transcription is not configured (set GROQ_API_KEY or WHISPER_URL)');
    const type = request.headers.get('content-type') ?? 'audio/webm';
    const audio = type.startsWith('audio/') || type.startsWith('application/octet-stream');
    if (!audio || !rawBody?.length) throw new AppError(400, 'Send audio as the request body');
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(rawBody)], { type }), `speech.${type.split('/')[1]?.split(';')[0] ?? 'webm'}`);
    form.append('model', service.model);
    form.append('prompt', SPEECH_HINT);
    // Includes how sure Whisper is that each part was speech at all.
    form.append('response_format', 'verbose_json');
    if (query.language) form.append('language', query.language);
    let response: Response;
    try {
      response = await fetch(service.url, {
        method: 'POST', body: form, headers: service.key ? { Authorization: `Bearer ${service.key}` } : {}, signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
      });
    } catch {
      throw new AppError(503, 'The transcription service is not reachable');
    }
    if (!response.ok) throw new AppError(502, 'Transcription failed');
    return { data: { text: spokenText(await response.json()) } };
  }),

  route('post', '/ai/voice/speech', {
    tag: 'AI', summary: 'Text to speech (MP3) in a male or female voice', limiter,
    body: z.object({ text, gender: z.enum(['female', 'male']) }),
  }, async ({ body }) => ({ file: { body: await synthesize(body.text, body.gender), type: 'audio/mpeg' } })),

  route('get', '/ai/status', { tag: 'AI', summary: 'Is the model ready?' }, async ({ userId }) => {
    const model = (await getPreferences(userId)).ai!.model || env.AI_MODEL;
    const base = { provider: getProvider().name, model, transcription: !!transcriber() };
    try {
      const models = await getProvider().listModels();
      const modelInstalled = models.includes(model) || models.includes(`${model}:latest`);
      return { data: { ...base, available: true, modelInstalled } };
    } catch (err) {
      return { data: { ...base, available: false, modelInstalled: false, error: (err as Error).message } };
    }
  }),

  route('get', '/ai/models', { tag: 'AI', summary: 'Installed models' }, async () => ({
    data: { default: env.AI_MODEL, models: await getProvider().listModels() },
  })),

  route('get', '/ai/conversations', { tag: 'AI', summary: 'Conversation history', query: pageQuery }, async ({ userId, query }) => {
    const { from: _from, to: _to, ...page } = query;
    return { data: await paginate(Conversation, { userId }, page, { lastMessageAt: -1 }) };
  }),

  route('get', '/ai/conversations/:id/messages', { tag: 'AI', summary: 'Messages of a conversation', params: idParams }, async ({ userId, params }) => {
    if (!(await Conversation.exists({ _id: params.id, userId }))) throw notFound('Conversation');
    const messages = await ConversationMessage.find({ conversationId: params.id, userId }).sort({ createdAt: -1, _id: -1 }).limit(100).lean();
    return { data: messages.reverse() };
  }),

  route('delete', '/ai/conversations/:id', { tag: 'AI', summary: 'Delete a conversation', params: idParams }, async ({ userId, params }) => {
    if (!(await Conversation.findOneAndDelete({ _id: params.id, userId }))) throw notFound('Conversation');
    await ConversationMessage.deleteMany({ conversationId: params.id, userId });
    return { message: 'Conversation deleted' };
  }),

  route('delete', '/ai/conversations', { tag: 'AI', summary: 'Delete all conversations' }, async ({ userId }) => {
    await Promise.all([Conversation.deleteMany({ userId }), ConversationMessage.deleteMany({ userId })]);
    return { message: 'Conversation history cleared' };
  }),

  route('post', '/ai/actions/:id', {
    tag: 'AI', summary: 'Confirm or reject a proposed action', params: idParams,
    body: z.object({ decision: z.enum(['confirm', 'reject']) }),
  }, async ({ userId, params, body }) => ({
    message: body.decision === 'confirm' ? 'Saved' : 'Discarded',
    data: await resolveAction(userId, params.id, body.decision),
  })),
];
