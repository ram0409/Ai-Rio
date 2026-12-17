/** Authenticated WebSocket push. With REDIS_URL, events are shared between API instances. */
import type { Server } from 'node:http';
import { Redis } from 'ioredis';
import { WebSocketServer, type WebSocket } from 'ws';
import { env } from '../config/env.js';
import { verifyToken } from '../http/auth.js';
import { logger } from '../lib/logger.js';

const CHANNEL = 'healthmate:events';
const sockets = new Map<string, Set<WebSocket>>();
let publisher: Redis | null = null;

function deliver(userId: string, payload: string) {
  for (const socket of sockets.get(userId) ?? []) {
    if (socket.readyState === socket.OPEN) socket.send(payload);
  }
}

export function publish(userId: string, event: { type: string; [key: string]: unknown }) {
  const payload = JSON.stringify(event);
  if (publisher) void publisher.publish(CHANNEL, JSON.stringify({ userId, payload }));
  else deliver(userId, payload);
}

export function attachRealtime(server: Server) {
  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 4096,
    // Browsers send an Origin; native clients (desktop agent) do not.
    verifyClient: ({ origin }: { origin?: string }) => !origin || env.webOrigins.includes(origin),
  });

  wss.on('connection', (socket) => {
    let userId: string | null = null;
    let alive = true;
    const authTimeout = setTimeout(() => socket.close(4001, 'auth timeout'), 5000);
    const heartbeat = setInterval(() => {
      if (!alive) return socket.terminate();
      alive = false;
      socket.ping();
    }, 30_000);

    socket.on('pong', () => (alive = true));
    socket.on('error', () => socket.terminate());
    socket.on('message', async (data) => {
      if (userId) return;
      try {
        const message = JSON.parse(data.toString());
        const id = message.type === 'auth' ? await verifyToken(String(message.token), true) : null;
        if (!id) return socket.close(4003, 'unauthorised');
        userId = id;
        clearTimeout(authTimeout);
        if (!sockets.has(id)) sockets.set(id, new Set());
        sockets.get(id)!.add(socket);
        socket.send(JSON.stringify({ type: 'ready' }));
      } catch {
        socket.close(4003, 'bad message');
      }
    });
    socket.on('close', () => {
      clearTimeout(authTimeout);
      clearInterval(heartbeat);
      if (!userId) return;
      const set = sockets.get(userId);
      set?.delete(socket);
      if (!set?.size) sockets.delete(userId);
    });
  });

  if (env.REDIS_URL) {
    publisher = new Redis(env.REDIS_URL);
    const subscriber = new Redis(env.REDIS_URL);
    for (const client of [publisher, subscriber]) client.on('error', (err) => logger.error({ err }, 'Redis error'));
    void subscriber.subscribe(CHANNEL);
    subscriber.on('message', (_channel, raw) => {
      const { userId, payload } = JSON.parse(raw);
      deliver(userId, payload);
    });
  }
  return wss;
}
