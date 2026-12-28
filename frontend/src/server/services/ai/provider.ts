/** Model providers. Only the backend talks to them; keys and URLs never reach the browser. */
import { env } from '../../config/env.js';
import { AppError } from '../../lib/errors.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  model?: string;
  /** JSON schema the reply must follow. */
  schema?: Record<string, unknown>;
  timeoutMs?: number;
}

export interface AIProvider {
  readonly name: string;
  chat(messages: ChatMessage[], options?: ChatOptions): Promise<string>;
  listModels(): Promise<string[]>;
}

async function call(url: string, init: RequestInit, timeoutMs: number): Promise<any> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    if ((err as Error).name === 'TimeoutError') throw new AppError(504, 'The AI model took too long to respond');
    throw new AppError(503, 'The AI service is not reachable');
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    if (response.status === 404 && /model/i.test(detail)) throw new AppError(503, 'The AI model is not installed');
    throw new AppError(502, 'The AI service returned an error', [detail.slice(0, 200)]);
  }
  return response.json();
}

const stripThinking = (text: string) => text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body),
});

class OllamaProvider implements AIProvider {
  readonly name = 'ollama';

  async chat(messages: ChatMessage[], options: ChatOptions = {}) {
    const data = await call(`${env.OLLAMA_URL}/api/chat`, json({
      model: options.model || env.AI_MODEL,
      messages,
      stream: false,
      think: false,
      format: options.schema,
      keep_alive: '10m',
      options: { temperature: 0.3, num_predict: 400 },
    }), options.timeoutMs ?? env.AI_TIMEOUT_MS);
    return stripThinking(data.message?.content ?? '');
  }

  async listModels() {
    const data = await call(`${env.OLLAMA_URL}/api/tags`, {}, 5000);
    return (data.models ?? []).map((m: { name: string }) => m.name);
  }
}

class OpenAICompatibleProvider implements AIProvider {
  readonly name = 'openai';
  private headers = (): Record<string, string> => (env.OPENAI_API_KEY ? { Authorization: `Bearer ${env.OPENAI_API_KEY}` } : {});

  async chat(messages: ChatMessage[], options: ChatOptions = {}) {
    const data = await call(`${env.OPENAI_BASE_URL}/chat/completions`, json({
      model: options.model || env.AI_MODEL,
      messages,
      temperature: 0.3,
      max_tokens: 400,
      ...(options.schema && { response_format: { type: 'json_schema', json_schema: { name: 'reply', schema: options.schema } } }),
    }, this.headers()), options.timeoutMs ?? env.AI_TIMEOUT_MS);
    return stripThinking(data.choices?.[0]?.message?.content ?? '');
  }

  async listModels() {
    const data = await call(`${env.OPENAI_BASE_URL}/models`, { headers: this.headers() }, 5000);
    return (data.data ?? []).map((m: { id: string }) => m.id);
  }
}

class GroqProvider implements AIProvider {
  readonly name = 'groq';
  private headers = (): Record<string, string> => (env.GROQ_API_KEY ? { Authorization: `Bearer ${env.GROQ_API_KEY}` } : {});

  async chat(messages: ChatMessage[], options: ChatOptions = {}) {
    const data = await call(`${env.GROQ_BASE_URL}/chat/completions`, json({
      model: options.model || env.AI_MODEL,
      messages,
      temperature: 0.3,
      max_tokens: 400,
      // Groq does not support OpenAI's response_format.json_schema; rely on system prompt for JSON shape.
    }, this.headers()), options.timeoutMs ?? env.AI_TIMEOUT_MS);
    return stripThinking(data.choices?.[0]?.message?.content ?? '');
  }

  async listModels() {
    const data = await call(`${env.GROQ_BASE_URL}/models`, { headers: this.headers() }, 5000);
    return (data.data ?? []).map((m: { id: string }) => m.id);
  }
}

let provider: AIProvider | null = null;
export const getProvider = (): AIProvider =>
  (provider ??= env.AI_PROVIDER === 'groq' ? new GroqProvider() : env.AI_PROVIDER === 'openai' ? new OpenAICompatibleProvider() : new OllamaProvider());

/** Lets tests substitute a fake model. */
export const setProvider = (next: AIProvider | null) => (provider = next);
