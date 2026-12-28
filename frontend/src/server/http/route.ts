import type { NextResponse } from 'next/server';
import { z } from 'zod';
import type { RateLimiter } from './rate-limit';

type Method = 'get' | 'post' | 'put' | 'delete';

export interface Ctx<B, Q, P> {
  request: Request;
  cookies: Record<string, string>;
  /** Collects cookies and headers to send with the response. */
  res: NextResponse;
  userId: string;
  body: B;
  query: Q;
  params: P;
  /** Set only for routes that declare `rawBody`. */
  rawBody?: Buffer;
}

export interface Result {
  data?: unknown;
  message?: string;
  status?: number;
  /** Sent as the whole JSON body, without the usual envelope. */
  raw?: unknown;
  /** Sent as a binary body. */
  file?: { body: ArrayBuffer; type: string };
}

export interface RouteDef {
  method: Method;
  path: string;
  tag: string;
  summary: string;
  auth: boolean;
  device: boolean;
  body?: z.ZodType;
  query?: z.ZodType;
  params?: z.ZodType;
  limiter?: RateLimiter;
  rawBody?: { limit: number };
  handler: (ctx: Ctx<any, any, any>) => Promise<Result | void>;
}

interface Options<B extends z.ZodType, Q extends z.ZodType, P extends z.ZodType> {
  tag: string;
  summary: string;
  /** Defaults to true. */
  auth?: boolean;
  /** Also accept the limited desktop-app device token. */
  device?: boolean;
  body?: B;
  query?: Q;
  params?: P;
  limiter?: RateLimiter;
  /** Read an audio/binary body instead of JSON. */
  rawBody?: { limit: number };
}

/** One definition drives routing, validation and the OpenAPI document. */
export function route<
  B extends z.ZodType = z.ZodUndefined,
  Q extends z.ZodType = z.ZodUndefined,
  P extends z.ZodType = z.ZodUndefined,
>(
  method: Method,
  path: string,
  options: Options<B, Q, P>,
  handler: (ctx: Ctx<z.output<B>, z.output<Q>, z.output<P>>) => Promise<Result | void>,
): RouteDef {
  return { auth: true, device: false, ...options, method, path, handler };
}
