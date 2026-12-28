/** Started once per server process by instrumentation.ts. */
import { env } from './config/env';
import { connectDb, disconnectDb } from './db/connect';
import { logger } from './lib/logger';
import { attachRealtime } from './services/realtime';
import { startScheduler } from './services/reminders/scheduler';

export async function boot() {
  if (env.isProd) {
    if (env.JWT_SECRET.length < 32) throw new Error('JWT_SECRET (min 32 characters) is required in production');
    if (!env.MONGODB_URI) throw new Error('MONGODB_URI is required in production');
  }
  await connectDb();
  attachRealtime();
  const stopScheduler = await startScheduler();

  let closing = false;
  const shutdown = async () => {
    if (closing) return;
    closing = true;
    setTimeout(() => process.exit(1), 8000).unref();
    await stopScheduler();
    await disconnectDb();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  logger.info(`API ready at /api/v1 (docs: /api/docs)`);
}
