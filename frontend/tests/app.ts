/** Exposes the route handler as a Node listener so supertest can drive it. */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Readable } from 'node:stream';
import { handleApi } from '../src/server/http/handler';

export async function app(req: IncomingMessage, res: ServerResponse) {
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const response = await handleApi(new Request(`http://localhost${req.url}`, {
    method: req.method,
    headers: req.headers as Record<string, string>,
    ...(hasBody && { body: Readable.toWeb(req) as ReadableStream, duplex: 'half' }),
  }));
  res.statusCode = response.status;
  response.headers.forEach((value, key) => res.setHeader(key, value));
  const cookies = response.headers.getSetCookie();
  if (cookies.length) res.setHeader('set-cookie', cookies);
  res.end(Buffer.from(await response.arrayBuffer()));
}
