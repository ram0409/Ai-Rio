import type { Request, RequestHandler, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate } from './auth.js';

type Method = 'get' | 'post' | 'put' | 'delete';

export interface Ctx<B, Q, P> {
  req: Request;
  res: Response;
  userId: string;
  body: B;
  query: Q;
  params: P;
}

export interface Result {
  data?: unknown;
  message?: string;
  status?: number;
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
  middleware: RequestHandler[];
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
  middleware?: RequestHandler[];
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
  return { auth: true, device: false, middleware: [], ...options, method, path, handler };
}

export function register(router: Router, routes: RouteDef[]) {
  for (const def of routes) {
    // Authenticate before route middleware so anonymous callers cannot reach e.g. the audio body parser.
    const chain: RequestHandler[] = def.auth ? [authenticate(def.device), ...def.middleware] : [...def.middleware];
    chain.push(async (req, res) => {
      const result = await def.handler({
        req,
        res,
        userId: res.locals.userId,
        body: def.body ? def.body.parse(req.body ?? {}) : undefined,
        query: def.query ? def.query.parse(req.query) : undefined,
        params: def.params ? def.params.parse(req.params) : undefined,
      });
      if (res.headersSent) return;
      res.status(result?.status ?? 200).json({
        success: true,
        message: result?.message ?? 'OK',
        data: result?.data ?? null,
      });
    });
    router[def.method](def.path, ...chain);
  }
}

const toSchema = (schema: z.ZodType) => z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' }) as any;

export function openApiDocument(routes: RouteDef[]) {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const def of routes) {
    const url = def.path.replace(/:(\w+)/g, '{$1}');
    const parameters: unknown[] = [...url.matchAll(/\{(\w+)\}/g)].map((m) => ({
      name: m[1], in: 'path', required: true, schema: { type: 'string' },
    }));
    if (def.query) {
      const q = toSchema(def.query);
      for (const [name, schema] of Object.entries(q.properties ?? {})) {
        parameters.push({ name, in: 'query', required: q.required?.includes(name) ?? false, schema });
      }
    }
    const json = (ref: string) => ({ 'application/json': { schema: { $ref: `#/components/schemas/${ref}` } } });
    (paths[url] ??= {})[def.method] = {
      tags: [def.tag],
      summary: def.summary,
      security: def.auth ? [{ bearer: [] }] : [],
      parameters,
      ...(def.body && {
        requestBody: { required: true, content: { 'application/json': { schema: toSchema(def.body) } } },
      }),
      responses: {
        200: { description: 'Success', content: json('Success') },
        400: { description: 'Validation or request error', content: json('Error') },
        ...(def.auth && { 401: { description: 'Not authenticated' } }),
      },
    };
  }
  return {
    openapi: '3.1.0',
    info: { title: 'HealthMate AI API', version: '1.0.0' },
    servers: [{ url: '/api/v1' }],
    components: {
      securitySchemes: { bearer: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        Success: { type: 'object', properties: { success: { const: true }, message: { type: 'string' }, data: {} } },
        Error: {
          type: 'object',
          properties: { success: { const: false }, message: { type: 'string' }, errors: { type: 'array', items: {} } },
        },
      },
    },
    paths,
  };
}
