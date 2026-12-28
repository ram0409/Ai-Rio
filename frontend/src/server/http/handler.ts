/** Serves every /api/v1 request from the Next.js route handler. */
import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { env } from '../config/env';
import { AppError } from '../lib/errors';
import { logger } from '../lib/logger';
import { authenticate } from './auth';
import { openApiDocument } from './openapi';
import { rateLimiter } from './rate-limit';
import type { Result, RouteDef } from './route';
import { allRoutes } from './routes';

const PREFIX = '/api/v1';
const JSON_LIMIT = 100 * 1024;

const globalLimiter = rateLimiter({ windowMs: 60_000, limit: env.isTest ? 10_000 : 600, message: 'Too many requests' });

const table = allRoutes.map((def) => {
  const keys: string[] = [];
  const source = def.path.replace(/:(\w+)/g, (_, key: string) => (keys.push(key), '([^/]+)'));
  return { def, keys, pattern: new RegExp(`^${source}/?$`) };
});

function match(method: string, path: string): { def: RouteDef; params: Record<string, string> } | null {
  for (const { def, keys, pattern } of table) {
    if (def.method !== method.toLowerCase()) continue;
    const found = pattern.exec(path);
    if (found) return { def, params: Object.fromEntries(keys.map((key, i) => [key, decodeURIComponent(found[i + 1]!)])) };
  }
  return null;
}

async function readBody(request: Request, limit: number): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (request.body) {
    for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      if (size > limit) throw new AppError(413, 'Request is too large');
      chunks.push(chunk);
    }
  }
  return Buffer.concat(chunks);
}

async function readJson(request: Request): Promise<unknown> {
  if (!request.headers.get('content-type')?.includes('application/json')) return {};
  const text = (await readBody(request, JSON_LIMIT)).toString('utf8');
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new AppError(400, 'Malformed JSON');
  }
}

const parseCookies = (header: string | null): Record<string, string> =>
  Object.fromEntries(
    (header ?? '').split(';').flatMap((part) => {
      const at = part.indexOf('=');
      if (at < 0) return [];
      const value = part.slice(at + 1).trim();
      try {
        return [[part.slice(0, at).trim(), decodeURIComponent(value)]];
      } catch {
        return [[part.slice(0, at).trim(), value]];
      }
    }),
  );

function errorResponse(err: any, path: string) {
  let status = 500;
  let message = 'Something went wrong';
  let errors: unknown[] = [];

  if (err instanceof AppError) ({ status, message, errors } = err);
  else if (err instanceof z.ZodError) {
    status = 400;
    errors = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
    message = err.issues[0] ? `${err.issues[0].path.join('.') || 'request'}: ${err.issues[0].message}` : 'Invalid request';
  } else if (err instanceof mongoose.Error.ValidationError || err instanceof mongoose.Error.CastError) {
    status = 400;
    message = 'Invalid data';
  } else if (err?.code === 11000) {
    status = 409;
    message = 'That already exists';
  }

  if (status >= 500 && !(err instanceof AppError)) logger.error({ err, url: path }, 'Request failed');
  return { status, body: { success: false, message, errors } };
}

export async function handleApi(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.slice(PREFIX.length) || '/';
  // Set by server.ts from the socket address, overwriting anything the client sent.
  const ip = request.headers.get('x-client-ip') ?? 'unknown';
  // Carries the cookies and headers a handler adds, including on errors.
  const res = new NextResponse();
  res.headers.set('Cache-Control', 'no-store');

  const reply = (body: unknown, status: number) => {
    const headers = new Headers(res.headers);
    headers.set('Content-Type', 'application/json; charset=utf-8');
    return new Response(JSON.stringify(body), { status, headers });
  };

  try {
    globalLimiter(ip);
    if (request.method === 'GET' && path === '/openapi.json') return reply(openApiDocument(allRoutes), 200);

    const found = match(request.method, path);
    if (!found) return reply({ success: false, message: 'Not found', errors: [] }, 404);
    const { def } = found;

    // Authenticate before reading the body so anonymous callers cannot upload audio.
    const userId = def.auth ? await authenticate(request.headers.get('authorization'), def.device) : '';
    def.limiter?.(ip);

    let body: unknown;
    let rawBody: Buffer | undefined;
    if (def.rawBody) rawBody = await readBody(request, def.rawBody.limit);
    else if (def.body) body = def.body.parse(await readJson(request));

    const result: Result | void = await def.handler({
      request,
      res,
      userId,
      cookies: parseCookies(request.headers.get('cookie')),
      body,
      rawBody,
      query: def.query ? def.query.parse(Object.fromEntries(url.searchParams)) : undefined,
      params: def.params ? def.params.parse(found.params) : undefined,
    });

    if (result?.file) {
      res.headers.set('Content-Type', result.file.type);
      return new Response(result.file.body, { status: 200, headers: res.headers });
    }
    if (result && 'raw' in result) return reply(result.raw, result.status ?? 200);
    return reply(
      { success: true, message: result?.message ?? 'OK', data: result?.data ?? null },
      result?.status ?? 200,
    );
  } catch (err) {
    const { status, body } = errorResponse(err, path);
    return reply(body, status);
  }
}
