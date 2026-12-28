import { z } from 'zod';
import type { RouteDef } from './route';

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
