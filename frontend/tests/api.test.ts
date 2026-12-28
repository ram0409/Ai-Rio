import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from './app';
import { connectDb, disconnectDb } from '../src/server/db/connect';
import { NotificationLog, Reminder, ReminderHistory, User, UserPreferences } from '../src/server/models/index';
import { setProvider } from '../src/server/services/ai/provider';
import { processDueReminders } from '../src/server/services/reminders/engine';

let mongo: MongoMemoryServer;
const api = '/api/v1';
let modelAnswer = '';

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await connectDb(mongo.getUri('test'));
  setProvider({ name: 'fake', chat: async () => modelAnswer,   listModels: async () => ['qwen3.5:4b'] });
});
afterAll(async () => {
  await disconnectDb();
  await mongo?.stop();
});

async function signUp(email: string) {
  const agent = request.agent(app);
  const res = await agent.post(`${api}/auth/register`).send({ fullName: 'Test User', email, password: 'Passw0rd!', timezone: 'UTC' });
  expect(res.status).toBe(201);
  const auth = { Authorization: `Bearer ${res.body.data.accessToken}` };
  const call = (method: 'get' | 'post' | 'put' | 'delete', url: string) => agent[method](api + url).set(auth);
  return { agent, call, userId: res.body.data.user.id as string };
}

describe('auth', () => {
  it('registers, rotates refresh tokens once and protects routes', async () => {
    const { agent } = await signUp('auth@example.com');
    expect((await request(app).get(`${api}/dashboard`)).status).toBe(401);
    expect((await agent.post(`${api}/auth/refresh`)).status).toBe(403); // missing CSRF header
    const refreshed = await agent.post(`${api}/auth/refresh`).set('X-Requested-With', 'healthmate');
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();

    const bad = await request(app).post(`${api}/auth/login`).send({ email: 'auth@example.com', password: 'nope' });
    expect(bad.status).toBe(401);
    const user = await User.findOne({ email: 'auth@example.com' }).select('+passwordHash');
    expect(user!.passwordHash).not.toContain('Passw0rd');
  });

  it('rejects weak passwords and operator injection', async () => {
    const weak = await request(app).post(`${api}/auth/register`).send({ fullName: 'A B', email: 'w@example.com', password: 'short' });
    expect(weak.status).toBe(400);
    const inject = await request(app).post(`${api}/auth/login`).send({ email: { $ne: null }, password: 'x' });
    expect(inject.status).toBe(400);
  });
});

describe('tracking', () => {
  it('logs water and reports it on the dashboard', async () => {
    const { call } = await signUp('water@example.com');
    const logged = await call('post', '/water/log').send({ amountMl: 250 });
    expect(logged.body).toMatchObject({ success: true, message: 'Water intake saved successfully', data: { amount: 250, unit: 'ml' } });
    const today = await call('get', '/water/today');
    expect(today.body.data).toMatchObject({ totalMl: 250, targetMl: 2500, percent: 10 });

    const dash = await call('get', '/dashboard');
    expect(dash.status).toBe(200);
    expect(dash.body.data.today.waterMl).toBe(250);
    expect(dash.body.data.recent[0]).toMatchObject({ kind: 'water', amountMl: 250 });
    expect(dash.body.data.week).toHaveLength(7);
  });

  it("keeps users out of each other's records", async () => {
    const a = await signUp('owner@example.com');
    const b = await signUp('other@example.com');
    const log = await a.call('post', '/water/log').send({ amountMl: 500 });
    expect((await b.call('delete', `/water/log/${log.body.data.id}`)).status).toBe(404);
    expect((await b.call('get', '/water/history')).body.data.total).toBe(0);
    const reminder = (await a.call('get', '/reminders')).body.data.items[0];
    expect((await b.call('get', `/reminders/${reminder._id}`)).status).toBe(404);
    expect((await b.call('delete', `/reminders/${reminder._id}`)).status).toBe(404);
  });

  it('requires consent for desktop monitoring and counts idempotently', async () => {
    const { call } = await signUp('screen@example.com');
    const session = {
      clientId: 'session-0001', startedAt: new Date(Date.now() - 600_000), endedAt: new Date(),
      activeSeconds: 500, idleSeconds: 60, apps: [{ name: 'chrome', seconds: 300 }],
    };
    expect((await call('post', '/screen-time/session').send(session)).status).toBe(403);
    await call('put', '/users/preferences').send({ privacy: { screenTimeConsent: true, appTrackingConsent: true } });
    await call('post', '/screen-time/session').send(session);
    await call('post', '/screen-time/session').send(session);
    const today = await call('get', '/screen-time/today');
    expect(today.body.data.activeSeconds).toBe(500);
    const usage = await call('get', '/screen-time/app-usage');
    expect(usage.body.data.apps).toEqual([{ appName: 'chrome', category: 'browser', seconds: 300 }]);
  });

  it('limits a device token to desktop routes', async () => {
    const { call } = await signUp('device@example.com');
    const token = (await call('post', '/auth/device-token').send({ name: 'PC' })).body.data.token;
    const auth = { Authorization: `Bearer ${token}` };
    expect((await request(app).get(`${api}/notifications`).set(auth)).status).toBe(200);
    expect((await request(app).get(`${api}/users/export`).set(auth)).status).toBe(401);
    expect((await request(app).delete(`${api}/users/account`).set(auth).send({ password: 'Passw0rd!' })).status).toBe(401);
  });

  it('records sleep, rejects overlaps and builds reports', async () => {
    const { call } = await signUp('sleep@example.com');
    const night = { sleepAt: new Date(Date.now() - 9 * 3_600_000), wakeAt: new Date(Date.now() - 3_600_000) };
    expect((await call('post', '/sleep/log').send(night)).body.data.durationMinutes).toBe(480);
    expect((await call('post', '/sleep/log').send(night)).status).toBe(409);
    const weekly = await call('get', '/insights/weekly');
    expect(weekly.body.data.metrics.sleepMinutes).toBe(480);
    modelAnswer = 'You walked 9999 steps.';
    const generated = await call('post', '/insights/generate').send({ period: 'daily' });
    expect(generated.body.data.narrative).toBe(''); // invented number discarded
    expect(generated.body.message).toMatch(/discarded/);
  });
});

describe('preferences', () => {
  it('gives older accounts the defaults for newer settings', async () => {
    const { call } = await signUp('older@example.com');
    await UserPreferences.collection.updateMany({}, { $unset: { quickWaterMl: 1, quickActivities: 1, breakMinutes: 1 } });
    const prefs = (await call('get', '/users/preferences')).body.data;
    expect(prefs.quickWaterMl).toEqual([100, 200, 250, 500]);
    expect(prefs.quickActivities).toHaveLength(3);
    expect(prefs.breakMinutes).toBe(5);
  });
});

describe('reminders', () => {
  it('creates built-in reminders, syncs preferences and fires from the scheduler', async () => {
    const { call, userId } = await signUp('remind@example.com');
    await call('put', '/users/preferences').send({ quietHours: { enabled: false } });
    const water = await Reminder.findOne({ userId, systemKey: 'water' });
    expect(water!.schedule.intervalMinutes).toBe(60);

    await call('put', '/water/goal').send({ reminderIntervalMinutes: 30 });
    expect((await Reminder.findOne({ userId, systemKey: 'water' }))!.schedule.intervalMinutes).toBe(30);

    const created = await call('post', '/reminders').send({
      type: 'custom', title: 'Stand-up call', schedule: { kind: 'daily', time: '11:00' },
    });
    expect(created.status).toBe(201);
    const id = created.body.data._id;
    await Reminder.updateOne({ _id: id }, { nextTriggerAt: new Date(Date.now() - 1000) });

    // Two concurrent ticks must deliver once.
    await Promise.all([processDueReminders(), processDueReminders()]);
    expect(await NotificationLog.countDocuments({ userId, reminderId: id })).toBe(1);
    expect((await Reminder.findById(id))!.nextTriggerAt!.getTime()).toBeGreaterThan(Date.now());

    expect((await call('post', `/reminders/${id}/snooze`).send({ minutes: 5 })).status).toBe(200);
    expect((await call('post', `/reminders/${id}/complete`)).status).toBe(200);
    const statuses = (await ReminderHistory.find({ reminderId: id }).sort({ _id: 1 })).map((h) => h.status);
    expect(statuses).toEqual(['triggered', 'snoozed', 'completed']);

    const past = await call('post', '/reminders').send({ type: 'custom', title: 'x', schedule: { kind: 'once', date: '2020-01-01', time: '10:00' } });
    expect(past.status).toBe(400);
    await call('delete', `/reminders/${water!.id}`);
    expect((await call('get', '/users/preferences')).body.data.reminders.water.enabled).toBe(false);
  });
});

describe('assistant', () => {
  it('saves a reminder only after confirmation', async () => {
    const { call, userId } = await signUp('ai@example.com');
    const ask = await call('post', '/ai/chat').send({ message: 'HealthMate, remind me to submit the report at 11:30 pm' });
    expect(ask.body.data.message.action.status).toBe('pending');
    expect(await Reminder.countDocuments({ userId, source: 'assistant' })).toBe(0);

    const yes = await call('post', '/ai/chat').send({ message: 'yes', conversationId: ask.body.data.conversationId });
    expect(yes.body.data.message.content).toMatch(/Saved/);
    expect(await Reminder.countDocuments({ userId, source: 'assistant' })).toBe(1);
    const again = await call('post', `/ai/actions/${ask.body.data.message._id}`).send({ decision: 'confirm' });
    expect(again.status).toBe(409);
  });

  it('answers from real data without a model', async () => {
    const { call } = await signUp('facts@example.com');
    await call('post', '/water/log').send({ amountMl: 750 });
    const res = await call('post', '/ai/voice/response').send({ transcript: "Give me today's health summary" });
    expect(res.body.data.message.content).toContain('750 ml out of 2500 ml');
    expect(res.body.data.speech.lang).toBe('en-IN');
  });

  it('validates model proposals and ignores unrequested actions', async () => {
    const { call } = await signUp('model@example.com');
    modelAnswer = JSON.stringify({ reply: 'Stay well.', action: { type: 'log_water', amountMl: 500 } });
    const chat = await call('post', '/ai/chat').send({ message: 'tell me something nice' });
    expect(chat.body.data.message.content).toBe('Stay well.');
    expect(chat.body.data.message.action).toBeUndefined();

    modelAnswer = JSON.stringify({ reply: 'Shall I?', action: { type: 'log_water', amountMl: 999999 } });
    const bad = await call('post', '/ai/chat').send({ message: 'please record my giant drink' });
    expect(bad.body.data.message.action).toBeUndefined();
  });
});

describe('account', () => {
  it('exports and deletes everything', async () => {
    const { call, userId } = await signUp('gone@example.com');
    await call('post', '/water/log').send({ amountMl: 200 });
    const data = await call('get', '/users/export');
    expect(data.body.waterLogs).toHaveLength(1);
    expect(JSON.stringify(data.body)).not.toContain('passwordHash');
    expect((await call('delete', '/users/account').send({ password: 'wrong' })).status).toBe(400);
    expect((await call('delete', '/users/account').send({ password: 'Passw0rd!' })).status).toBe(200);
    expect(await Reminder.countDocuments({ userId })).toBe(0);
    expect((await call('get', '/dashboard')).status).toBe(401);
  });

  it('publishes OpenAPI documentation', async () => {
    const res = await request(app).get(`${api}/openapi.json`);
    expect(Object.keys(res.body.paths)).toContain('/reminders/{id}/snooze');
  });
});
