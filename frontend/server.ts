/**
 * Custom Next.js server. Route handlers cannot hold WebSockets, so this owns the
 * /ws upgrade; the application code attaches to it from instrumentation.ts.
 */
import { createServer } from 'node:http';
import next from 'next';
import { WebSocketServer } from 'ws';

if (process.argv.includes('--production')) Object.assign(process.env, { NODE_ENV: 'production' });
const dev = process.env.NODE_ENV !== 'production';

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
globalThis.healthmateWss = wss;

const app = next({ dev });
await app.prepare(); // loads .env files and runs instrumentation.ts
const handle = app.getRequestHandler();
const upgrade = app.getUpgradeHandler();

const port = Number(process.env.PORT ?? 3000);
const proxies = Number(process.env.TRUST_PROXY ?? 0);

const server = createServer((req, res) => {
  // With reverse proxies in front, take the address the outermost trusted one saw.
  const forwarded = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  req.headers['x-client-ip'] = (proxies && forwarded.at(-proxies)) || req.socket.remoteAddress || 'unknown';
  void handle(req, res);
});

server.on('upgrade', (req, socket, head) => {
  if (new URL(req.url ?? '/', 'http://localhost').pathname === '/ws') {
    wss.handleUpgrade(req, socket, head, (client) => wss.emit('connection', client, req));
  } else {
    void upgrade(req, socket, head); // Next.js hot reload
  }
});

server.listen(port, () => console.log(`HealthMate AI on http://localhost:${port}`));
