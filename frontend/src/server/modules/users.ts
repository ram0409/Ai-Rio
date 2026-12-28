/** Profile, preferences, onboarding, data export and account deletion. */
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { hhmm, language, timezone } from '../http/common';
import { route } from '../http/route';
import { AppError } from '../lib/errors';
import { User, UserPreferences, userOwnedModels } from '../models/index';
import { rescheduleAll, syncSystemReminders, SYSTEM_KEYS, type SystemKey } from '../services/reminders/system';
import { getPreferences } from '../services/stats';
import { publicUser } from './auth';

const interval = z.object({ enabled: z.boolean(), intervalMinutes: z.number().int().min(5).max(480) }).partial();
const toggle = z.object({ enabled: z.boolean() }).partial();
const meal = z.object({ enabled: z.boolean(), time: hhmm }).partial();

export const preferencesPatch = z
  .object({
    language,
    timezone,
    workStart: hhmm,
    workEnd: hhmm,
    workDays: z.array(z.number().int().min(1).max(7)).min(1).max(7),
    wakeTime: hhmm,
    sleepTime: hhmm,
    waterTargetMl: z.number().int().min(500).max(8000),
    sleepTargetHours: z.number().min(4).max(12),
    reminders: z.object({
      water: interval, eye: interval, stand: interval, stretch: interval, walk: interval, meals: toggle, sleep: toggle,
    }).partial(),
    eyeCare: z.object({ durationSeconds: z.number().int().min(10).max(300), blinkReminder: z.boolean() }).partial(),
    mealSchedule: z.object({ breakfast: meal, lunch: meal, dinner: meal, snack: meal }).partial(),
    quietHours: z.object({ enabled: z.boolean(), start: hhmm, end: hhmm }).partial(),
    notifications: z.object({ browser: z.boolean(), desktop: z.boolean(), voice: z.boolean() }).partial(),
    voice: z.object({
      gender: z.enum(['female', 'male']), muted: z.boolean(), volume: z.number().min(0).max(1), rate: z.number().min(0.5).max(2),
      autoSpeak: z.boolean(), inputEngine: z.enum(['browser', 'whisper']),
    }).partial(),
    ai: z.object({ model: z.string().max(100), useHealthContext: z.boolean() }).partial(),
    privacy: z.object({
      screenTimeConsent: z.boolean(), appTrackingConsent: z.boolean(),
      keepConversations: z.boolean(), retentionDays: z.number().int().min(30).max(3650),
    }).partial(),
    quickWaterMl: z.array(z.number().int().min(1).max(3000)).max(8),
    quickActivities: z.array(z.object({
      label: z.string().trim().min(1).max(40),
      type: z.enum(['stand', 'stretch', 'walk', 'exercise']),
      durationMinutes: z.number().int().min(1).max(600),
    })).max(8),
    breakMinutes: z.number().int().min(1).max(120),
    theme: z.enum(['dark', 'light', 'system']),
    dietPreference: z.enum(['any', 'vegetarian', 'vegan']),
  })
  .partial()
  .strict();

export type PreferencesPatch = z.infer<typeof preferencesPatch>;

/** Turns a nested patch into dotted $set paths so sibling settings are preserved. */
function flatten(value: Record<string, unknown>, prefix = '', out: Record<string, unknown> = {}) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix + key;
    if (child && typeof child === 'object' && !Array.isArray(child)) flatten(child as Record<string, unknown>, `${path}.`, out);
    else if (child !== undefined) out[path] = child;
  }
  return out;
}

/** Which system reminders a preference change affects. */
function affectedReminders(paths: string[]): SystemKey[] {
  const keys = new Set<SystemKey>();
  const add = (...k: SystemKey[]) => k.forEach((v) => keys.add(v));
  for (const path of paths) {
    const [root, child] = path.split('.');
    if (root === 'language' || root === 'timezone') add(...SYSTEM_KEYS);
    else if (['workStart', 'workEnd', 'workDays'].includes(root!)) add('eye', 'stand', 'stretch', 'walk');
    else if (root === 'wakeTime') add('water');
    else if (root === 'sleepTime') add('water', 'sleep');
    else if (root === 'reminders' && child === 'meals') add('breakfast', 'lunch', 'dinner', 'snack');
    else if (root === 'reminders') add(child as SystemKey);
    else if (root === 'mealSchedule') add(child as SystemKey);
  }
  return [...keys];
}

export async function updatePreferences(userId: string, patch: PreferencesPatch) {
  const set = flatten(patch);
  if (patch.privacy?.screenTimeConsent === false) set['privacy.appTrackingConsent'] = false;
  if (Object.keys(set).length) await UserPreferences.updateOne({ userId }, { $set: set }, { runValidators: true });
  const keys = affectedReminders(Object.keys(set));
  if (patch.timezone) await rescheduleAll(userId, patch.timezone);
  if (keys.length) await syncSystemReminders(userId, keys);
  return getPreferences(userId);
}

const profile = z.object({
  fullName: z.string().trim().min(2).max(80),
  age: z.number().int().min(10).max(120).nullable(),
  occupation: z.string().trim().max(80),
}).partial();

export const userRoutes = [
  route('get', '/users/profile', { tag: 'Users', summary: 'Get profile' }, async ({ userId }) => ({
    data: publicUser(await User.findById(userId)),
  })),

  route('put', '/users/profile', { tag: 'Users', summary: 'Update profile', body: profile }, async ({ userId, body }) => {
    const user = await User.findByIdAndUpdate(userId, body, { returnDocument: 'after', runValidators: true });
    return { message: 'Profile saved', data: publicUser(user) };
  }),

  route('get', '/users/preferences', { tag: 'Users', summary: 'Get preferences', device: true }, async ({ userId }) => ({
    data: await getPreferences(userId),
  })),

  route('put', '/users/preferences', { tag: 'Users', summary: 'Update preferences', body: preferencesPatch }, async ({ userId, body }) => ({
    message: 'Settings saved',
    data: await updatePreferences(userId, body),
  })),

  route('post', '/users/onboarding', {
    tag: 'Users', summary: 'Finish onboarding; every field is optional',
    body: z.object({ profile: profile.default({}), preferences: preferencesPatch.default({}) }),
  }, async ({ userId, body }) => {
    const preferences = await updatePreferences(userId, body.preferences);
    const user = await User.findByIdAndUpdate(
      userId, { ...body.profile, onboardingCompleted: true }, { returnDocument: 'after', runValidators: true },
    );
    return { message: 'You are all set', data: { user: publicUser(user), preferences } };
  }),

  route('get', '/users/export', { tag: 'Account', summary: 'Download all your data as JSON' }, async ({ userId, res }) => {
    const user = await User.findById(userId).lean();
    const collections = await Promise.all(
      userOwnedModels.map(async (model: any) => [model.collection.name, await model.find({ userId }).lean()]),
    );
    res.headers.set('Content-Disposition', 'attachment; filename="healthmate-data.json"');
    return { raw: { exportedAt: new Date(), profile: publicUser(user), ...Object.fromEntries(collections) } };
  }),

  route('delete', '/users/account', {
    tag: 'Account', summary: 'Permanently delete the account and all data',
    body: z.object({ password: z.string().min(1).max(200) }),
  }, async ({ userId, body }) => {
    const user = await User.findById(userId).select('+passwordHash');
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) throw new AppError(400, 'Password is incorrect');
    await Promise.all(userOwnedModels.map((model: any) => model.deleteMany({ userId })));
    await user.deleteOne();
    return { message: 'Your account and data were deleted' };
  }),
];
