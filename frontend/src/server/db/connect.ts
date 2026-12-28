import { mkdirSync } from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';
import { appRoot, env } from '../config/env';
import { logger } from '../lib/logger';

const EMBEDDED_PORT = 27517;
let embedded: { stop: (opts?: { doCleanup?: boolean }) => Promise<unknown> } | null = null;

mongoose.set('strictQuery', true);

export async function connectDb(uri = env.MONGODB_URI): Promise<void> {
  if (mongoose.connection.readyState === 1) return;
  if (uri) {
    await mongoose.connect(uri);
    return;
  }

  // Development only: reuse a running embedded instance (e.g. left over from a restart) or start one.
  const localUri = `mongodb://127.0.0.1:${EMBEDDED_PORT}/healthmate`;
  try {
    await mongoose.connect(localUri, { serverSelectionTimeoutMS: 800 });
    return;
  } catch {
    await mongoose.disconnect();
  }

  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const dbPath = path.join(appRoot, '.data', 'db');
  mkdirSync(dbPath, { recursive: true });
  logger.info('No MONGODB_URI set: starting embedded MongoDB (the first run downloads it once)');
  embedded = await MongoMemoryServer.create({
    instance: { port: EMBEDDED_PORT, dbPath, storageEngine: 'wiredTiger' },
  });
  await mongoose.connect(localUri);
}

export async function disconnectDb(): Promise<void> {
  // Stopping the embedded server is a hard kill on Windows, so flush recent writes to disk first.
  if (embedded) await mongoose.connection.db?.admin().command({ fsync: 1 });
  await mongoose.disconnect();
  await embedded?.stop({ doCleanup: false });
  embedded = null;
}
