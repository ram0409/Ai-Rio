/** Creates a demo account with two weeks of sample data. Development only. */
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { DateTime } from 'luxon';
import { env } from './config/env.js';
import { connectDb, disconnectDb } from './db/connect.js';
import {
  ActivityLog, AppUsageLog, EyeCareLog, MealLog, ScreenTimeSession, SleepLog, User, UserPreferences,
  WaterLog, userOwnedModels,
} from './models/index.js';
import { syncSystemReminders } from './services/reminders/system.js';

const DEMO = { email: 'netkathirtestmail@gmail.com', password: 'Systemadmin@321', name: 'Priya Raman' };
const TZ = process.env.SEED_TIMEZONE || Intl.DateTimeFormat().resolvedOptions().timeZone;

if (env.isProd) throw new Error('Refusing to seed a production database');

// Fixed seed so repeated runs give the same shaped data.
let state = 42;
const random = () => (state = (state * 48271) % 2147483647) / 2147483647;
const between = (min: number, max: number) => Math.round(min + random() * (max - min));

await connectDb();
const existing = await User.findOne({ email: DEMO.email });
if (existing) {
  await Promise.all(userOwnedModels.map((model: any) => model.deleteMany({ userId: existing._id })));
  await existing.deleteOne();
}

const user = await User.create({
  email: DEMO.email, fullName: DEMO.name, occupation: 'Software developer', age: 29,
  passwordHash: await bcrypt.hash(DEMO.password, 12), emailVerified: true, onboardingCompleted: true,
});
const userId = user._id;
await UserPreferences.create({
  userId, timezone: TZ, privacy: { screenTimeConsent: true, appTrackingConsent: true },
});

const now = DateTime.now().setZone(TZ);
for (let back = 13; back >= 0; back--) {
  const day = now.minus({ days: back }).startOf('day');
  const localDate = day.toISODate()!;
  const at = (hour: number, minute = 0) => day.set({ hour, minute }).toJSDate();
  const past = (date: Date) => date.getTime() <= Date.now();
  const weekend = day.weekday > 5;

  const water = [8, 10, 11, 13, 15, 16, 18, 20].slice(0, between(5, 8)).map((hour) => ({
    userId, localDate, loggedAt: at(hour, between(0, 59)), amountMl: [200, 250, 300, 500][between(0, 3)]!, source: 'seed',
  }));
  await WaterLog.insertMany(water.filter((w) => past(w.loggedAt)));

  const wake = at(6, between(30, 59));
  if (past(wake)) {
    const minutes = between(340, 480);
    await SleepLog.create({
      userId, localDate, wakeAt: wake, sleepAt: new Date(wake.getTime() - minutes * 60_000),
      durationMinutes: minutes, quality: between(3, 5),
    });
  }

  const meals = [
    { mealType: 'breakfast', at: at(8, 40), description: 'Idli and sambar', healthy: true },
    { mealType: 'lunch', at: at(13, 10), description: 'Rice, dal and vegetables', healthy: true },
    { mealType: 'dinner', at: at(20, 15), description: 'Chapati and curry', healthy: true },
  ];
  await MealLog.insertMany(meals.filter((m) => past(m.at)).map((m) => ({ ...m, userId, localDate })));

  if (weekend) continue;
  for (const [startHour, endHour] of [[9, 11], [11, 13], [14, 16], [16, 18]] as const) {
    const startedAt = at(startHour, 10);
    const endedAt = at(endHour, 0);
    if (!past(endedAt)) continue;
    const active = between(75, 100) * 60;
    const session = await ScreenTimeSession.create({
      userId, localDate, clientId: randomUUID(), source: 'desktop', startedAt, endedAt,
      activeSeconds: active, idleSeconds: between(2, 10) * 60,
    });
    const split: [string, string, number][] = [['Code', 'development', 0.5], ['chrome', 'browser', 0.3], ['Teams', 'communication', 0.2]];
    await AppUsageLog.insertMany(split.map(([appName, category, share]) => ({
      userId, localDate, sessionId: session._id, appName, category, seconds: Math.round(active * share),
    })));
    if (random() > 0.3) {
      await ActivityLog.create({ userId, localDate, at: endedAt, type: (['stand', 'stretch', 'walk'] as const)[between(0, 2)]!, durationMinutes: between(3, 10) });
    }
    await EyeCareLog.insertMany([20, 40, 60].map((offset) => ({
      userId, localDate, at: new Date(startedAt.getTime() + offset * 60_000),
      status: random() > 0.25 ? 'completed' : 'skipped', durationSeconds: 20,
    })));
  }
}

await syncSystemReminders(String(userId));
console.log(`Seeded demo account (timezone ${TZ}).\n  Email:    ${DEMO.email}\n  Password: ${DEMO.password}`);
await disconnectDb();
