/** Swagger UI, served from the swagger-ui-dist package. */
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { getAbsoluteFSPath } from 'swagger-ui-dist';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ASSETS: Record<string, string> = {
  'swagger-ui.css': 'text/css',
  'swagger-ui-bundle.js': 'text/javascript',
};

const PAGE = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>HealthMate AI API</title><link rel="stylesheet" href="/api/docs/swagger-ui.css"></head>
<body><div id="docs"></div>
<script src="/api/docs/swagger-ui-bundle.js"></script>
<script src="/api/docs/init.js"></script>
</body></html>`;

const send = (body: string | Uint8Array<ArrayBuffer>, type: string) =>
  new Response(body, { headers: { 'Content-Type': `${type}; charset=utf-8` } });

export async function GET(_request: Request, { params }: { params: Promise<{ file?: string[] }> }) {
  const file = (await params).file?.join('/');
  if (!file) return send(PAGE, 'text/html');
  if (file === 'init.js') return send("SwaggerUIBundle({ url: '/api/v1/openapi.json', dom_id: '#docs' });", 'text/javascript');
  if (!Object.hasOwn(ASSETS, file)) return new Response('Not found', { status: 404 });
  return send(new Uint8Array(await readFile(path.join(getAbsoluteFSPath(), file))), ASSETS[file]!);
}
