import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

export const backendRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

const envFile = path.join(backendRoot, '.env');
if (existsSync(envFile) && process.env.NODE_ENV !== 'test') process.loadEnvFile(envFile);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000),
  WEB_ORIGIN: z.string().default('http://localhost:3000'),
  MONGODB_URI: z.string().default(''),
  JWT_SECRET: z.string().default(''),
  ACCESS_TOKEN_MINUTES: z.coerce.number().positive().default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().positive().default(30),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  REDIS_URL: z.string().default(''),
  SCHEDULER_INTERVAL_SECONDS: z.coerce.number().min(5).default(15),
  AI_PROVIDER: z.enum(['ollama', 'openai', 'groq']).default('ollama'),
  AI_MODEL: z.string().default('qwen/qwen3.8-27b'),
  AI_TIMEOUT_MS: z.coerce.number().positive().default(30_000),
  OLLAMA_URL: z.string().default('http://127.0.0.1:11434'),
  OPENAI_BASE_URL: z.string().default(''),
  OPENAI_API_KEY: z.string().default(''),
  GROQ_BASE_URL: z.string().default('https://api.groq.com/openai/v1'),
  GROQ_API_KEY: z.string().default(''),
  WHISPER_URL: z.string().default(''),
  WHISPER_MODEL: z.string().default('whisper-1'),
  SMTP_URL: z.string().default(''),
  MAIL_FROM: z.string().default('HealthMate AI <no-reply@healthmate.local>'),
});

const parsed = schema.parse(process.env);
const isProd = parsed.NODE_ENV === 'production';

/** Development only: a random secret kept on disk so restarts do not sign everyone out. */
function devSecret(): string {
  if (parsed.NODE_ENV === 'test') return randomBytes(48).toString('hex');
  const file = path.join(backendRoot, '.data', 'jwt-secret');
  if (existsSync(file)) return readFileSync(file, 'utf8').trim();
  mkdirSync(path.dirname(file), { recursive: true });
  const secret = randomBytes(48).toString('hex');
  writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

if (isProd) {
  if (parsed.JWT_SECRET.length < 32) throw new Error('JWT_SECRET (min 32 characters) is required in production');
  if (!parsed.MONGODB_URI) throw new Error('MONGODB_URI is required in production');
}

export const env = {
  ...parsed,
  isProd,
  isTest: parsed.NODE_ENV === 'test',
  JWT_SECRET: parsed.JWT_SECRET || devSecret(),
  webOrigins: parsed.WEB_ORIGIN.split(',').map((s) => s.trim().replace(/\/$/, '')),
};
