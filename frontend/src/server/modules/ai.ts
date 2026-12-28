import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { idParams, language, objectId, pageQuery, paginate } from '../http/common.js';
import { route } from '../http/route.js';
import { AppError, notFound } from '../lib/errors.js';
import { Conversation, ConversationMessage } from '../models/index.js';
import { handleMessage, resolveAction } from '../services/ai/assistant.js';
import { getProvider } from '../services/ai/provider.js';
import { getPreferences } from '../services/stats.js';

const limiter = rateLimit({
  windowMs: 60_000,
  limit: env.isTest ? 1000 : 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Wait a moment.', errors: [] },
});

const text = z.string().trim().min(1).max(1000);
const conversation = { conversationId: objectId.optional(), language: language.optional() };

export const aiRoutes = [
  route('post', '/ai/chat', {
    tag: 'AI', summary: 'Send a text message', middleware: [limiter],
    body: z.object({ message: text, ...conversation }),
  }, async ({ userId, body }) => ({
    data: await handleMessage(userId, { text: body.message, source: 'text', conversationId: body.conversationId, language: body.language }),
  })),

  route('post', '/ai/voice/response', {
    tag: 'AI', summary: 'Answer a spoken request (transcript in, speakable reply out)', middleware: [limiter],
    body: z.object({ transcript: text, ...conversation }),
  }, async ({ userId, body }) => ({
    data: await handleMessage(userId, { text: body.transcript, source: 'voice', conversationId: body.conversationId, language: body.language }),
  })),

  route('post', '/ai/voice/transcription', {
    tag: 'AI', summary: 'Speech to text with Whisper. Send the audio as the raw request body; it is not stored.',
    query: z.object({ language: language.optional() }),
    middleware: [limiter, express.raw({ type: ['audio/*', 'application/octet-stream'], limit: '10mb' })],
  }, async ({ req, query }) => {
    if (!env.WHISPER_URL) throw new AppError(503, 'Speech transcription is not configured (set WHISPER_URL)');
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new AppError(400, 'Send audio as the request body');
    const type = req.headers['content-type'] ?? 'audio/webm';
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(req.body)], { type }), `speech.${type.split('/')[1]?.split(';')[0] ?? 'webm'}`);
    form.append('model', env.WHISPER_MODEL);
    if (query.language) form.append('language', query.language);
    let response: Response;
    try {
      response = await fetch(`${env.WHISPER_URL}/v1/audio/transcriptions`, {
        method: 'POST', body: form, signal: AbortSignal.timeout(env.AI_TIMEOUT_MS),
      });
    } catch {
      throw new AppError(503, 'The transcription service is not reachable');
    }
    if (!response.ok) throw new AppError(502, 'Transcription failed');
    const result = (await response.json()) as { text?: string };
    return { data: { text: (result.text ?? '').trim() } };
  }),

  route('get', '/ai/status', { tag: 'AI', summary: 'Is the model ready?' }, async ({ userId }) => {
    const model = (await getPreferences(userId)).ai!.model || env.AI_MODEL;
    const base = { provider: getProvider().name, model, transcription: !!env.WHISPER_URL };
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
