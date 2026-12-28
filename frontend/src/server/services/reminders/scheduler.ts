/** Background jobs: BullMQ when REDIS_URL is set (safe across instances), a local timer otherwise. */
import { env } from '../../config/env.js';
import { logger } from '../../lib/logger.js';
import { UserPreferences, userOwnedModels, Reminder } from '../../models/index.js';
import { processDueReminders } from './engine.js';

/** Deletes tracking records older than each user's retention setting. */
export async function applyRetention(now = Date.now()) {
  const keep = new Set<unknown>([UserPreferences, Reminder]);
  for await (const prefs of UserPreferences.find().select('userId privacy.retentionDays').lean().cursor()) {
    const cutoff = new Date(now - (prefs.privacy?.retentionDays ?? 365) * 86_400_000);
    for (const model of userOwnedModels) {
      if (keep.has(model)) continue;
      await (model as any).deleteMany({ userId: prefs.userId, createdAt: { $lt: cutoff } });
    }
  }
}

const RETENTION_EVERY_MS = 6 * 3_600_000;

export async function startScheduler(): Promise<() => Promise<void>> {
  const every = env.SCHEDULER_INTERVAL_SECONDS * 1000;

  if (env.REDIS_URL) {
    const { Queue, Worker } = await import('bullmq');
    const connection = { url: env.REDIS_URL, maxRetriesPerRequest: null };
    const queue = new Queue('healthmate', { connection });
    await queue.upsertJobScheduler('reminders', { every }, { name: 'reminders', opts: { removeOnComplete: true, removeOnFail: 50 } });
    await queue.upsertJobScheduler('retention', { every: RETENTION_EVERY_MS }, { name: 'retention', opts: { removeOnComplete: true, removeOnFail: 10 } });
    const worker = new Worker(
      'healthmate',
      async (job) => (job.name === 'retention' ? applyRetention() : processDueReminders()),
      { connection },
    );
    worker.on('failed', (job, err) => logger.error({ err, job: job?.id }, 'Scheduled job failed'));
    logger.info('Scheduler running on BullMQ');
    return async () => {
      await worker.close();
      await queue.close();
    };
  }

  let busy = false;
  const tick = async () => {
    if (busy) return;
    busy = true;
    try {
      await processDueReminders();
    } catch (err) {
      logger.error({ err }, 'Scheduler tick failed');
    } finally {
      busy = false;
    }
  };
  const retain = () => applyRetention().catch((err) => logger.error({ err }, 'Retention failed'));
  const timers = [setInterval(tick, every), setInterval(retain, RETENTION_EVERY_MS)];
  void tick();
  logger.info('Scheduler running in-process (set REDIS_URL to use BullMQ)');
  return async () => timers.forEach(clearInterval);
}
