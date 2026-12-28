import { createServer } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './db/connect.js';
import { logger } from './lib/logger.js';
import { attachRealtime } from './services/realtime.js';
import { startScheduler } from './services/reminders/scheduler.js';

await connectDb();
const server = createServer(createApp());
const realtime = attachRealtime(server);
const stopScheduler = await startScheduler();

server.listen(env.PORT, () => {
  logger.info(`API on http://localhost:${env.PORT}/api/v1  (docs: http://localhost:${env.PORT}/api/docs)`);
});

let closing = false;
async function shutdown() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(1), 8000).unref();
  await stopScheduler();
  for (const client of realtime.clients) client.terminate();
  server.close();
  await disconnectDb();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
