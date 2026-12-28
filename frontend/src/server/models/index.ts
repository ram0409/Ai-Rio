import mongoose, { Schema, type InferSchemaType } from 'mongoose';

const userRef = { type: Schema.Types.ObjectId, ref: 'User', required: true } as const;
const localDate = { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ } as const;
const hhmm = { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ } as const;
const options = { timestamps: true } as const;

export const REMINDER_TYPES = ['water', 'eye', 'stretch', 'stand', 'walk', 'food', 'sleep', 'custom'] as const;
export type ReminderType = (typeof REMINDER_TYPES)[number];
export const ACTIVITY_TYPES = ['stand', 'stretch', 'walk', 'exercise', 'steps', 'break', 'idle'] as const;
export const MEAL_TYPES = ['breakfast', 'lunch', 'dinner', 'snack', 'other'] as const;

/* ---------- users ---------- */
const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    fullName: { type: String, required: true, trim: true, maxlength: 80 },
    age: { type: Number, min: 10, max: 120 },
    occupation: { type: String, maxlength: 80 },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    emailVerified: { type: Boolean, default: false },
    onboardingCompleted: { type: Boolean, default: false },
    verifyTokenHash: { type: String, select: false, index: true, sparse: true },
    verifyTokenExpires: { type: Date, select: false },
    resetTokenHash: { type: String, select: false, index: true, sparse: true },
    resetTokenExpires: { type: Date, select: false },
    refreshTokens: { type: [{ _id: false, hash: String, expiresAt: Date }], select: false },
    deviceTokens: { type: [{ hash: String, name: String, createdAt: Date, lastSeenAt: Date }], select: false },
  },
  options,
);
userSchema.index({ 'refreshTokens.hash': 1 });
userSchema.index({ 'deviceTokens.hash': 1 });
export const User = (mongoose.models.User as ReturnType<typeof defineUser>) ?? defineUser();
function defineUser() {
  return mongoose.model('User', userSchema);
}

/* ---------- userPreferences ---------- */
const intervalPref = (enabled: boolean, minutes: number) => ({
  enabled: { type: Boolean, default: enabled },
  intervalMinutes: { type: Number, default: minutes, min: 5, max: 480 },
});
const mealPref = (enabled: boolean, time: string) => ({
  enabled: { type: Boolean, default: enabled },
  time: { ...hhmm, default: time },
});

const preferencesSchema = new Schema(
  {
    userId: { ...userRef, unique: true },
    language: { type: String, enum: ['en', 'ta'], default: 'en' },
    timezone: { type: String, default: 'UTC' },
    workStart: { ...hhmm, default: '09:00' },
    workEnd: { ...hhmm, default: '18:00' },
    workDays: { type: [Number], default: [1, 2, 3, 4, 5] },
    wakeTime: { ...hhmm, default: '07:00' },
    sleepTime: { ...hhmm, default: '23:00' },
    waterTargetMl: { type: Number, default: 2500, min: 500, max: 8000 },
    sleepTargetHours: { type: Number, default: 8, min: 4, max: 12 },
    reminders: {
      water: intervalPref(true, 60),
      eye: intervalPref(true, 20),
      stand: intervalPref(true, 50),
      stretch: intervalPref(false, 90),
      walk: intervalPref(false, 120),
      meals: { enabled: { type: Boolean, default: true } },
      sleep: { enabled: { type: Boolean, default: true } },
    },
    eyeCare: {
      durationSeconds: { type: Number, default: 20, min: 10, max: 300 },
      blinkReminder: { type: Boolean, default: true },
    },
    mealSchedule: {
      breakfast: mealPref(true, '08:30'),
      lunch: mealPref(true, '13:00'),
      dinner: mealPref(true, '20:00'),
      snack: mealPref(false, '16:30'),
    },
    quietHours: {
      enabled: { type: Boolean, default: true },
      start: { ...hhmm, default: '22:30' },
      end: { ...hhmm, default: '07:00' },
    },
    notifications: {
      browser: { type: Boolean, default: true },
      desktop: { type: Boolean, default: true },
      voice: { type: Boolean, default: true },
    },
    voice: {
      gender: { type: String, enum: ['female', 'male'], default: 'female' },
      muted: { type: Boolean, default: false },
      volume: { type: Number, default: 0.9, min: 0, max: 1 },
      rate: { type: Number, default: 1, min: 0.5, max: 2 },
      autoSpeak: { type: Boolean, default: true },
      inputEngine: { type: String, enum: ['browser', 'whisper'], default: 'browser' },
    },
    ai: {
      model: { type: String, default: '' },
      useHealthContext: { type: Boolean, default: true },
    },
    privacy: {
      screenTimeConsent: { type: Boolean, default: false },
      appTrackingConsent: { type: Boolean, default: false },
      keepConversations: { type: Boolean, default: true },
      retentionDays: { type: Number, default: 365, min: 30, max: 3650 },
    },
    // One-tap buttons on the entry screens.
    quickWaterMl: { type: [Number], default: () => [100, 200, 250, 500] },
    quickActivities: {
      type: [{
        _id: false,
        label: { type: String, required: true },
        type: { type: String, enum: ['stand', 'stretch', 'walk', 'exercise'], required: true },
        durationMinutes: { type: Number, required: true },
      }],
      default: () => [
        { label: 'I stood up', type: 'stand', durationMinutes: 2 },
        { label: 'I stretched', type: 'stretch', durationMinutes: 5 },
        { label: 'I walked 10 min', type: 'walk', durationMinutes: 10 },
      ],
    },
    breakMinutes: { type: Number, default: 5, min: 1, max: 120 },
    theme: { type: String, enum: ['dark', 'light', 'system'], default: 'dark' },
    dietPreference: { type: String, enum: ['any', 'vegetarian', 'vegan'], default: 'any' },
  },
  options,
);
export const UserPreferences = (mongoose.models.UserPreferences as ReturnType<typeof defineUserPreferences>) ?? defineUserPreferences();
function defineUserPreferences() {
  return mongoose.model('UserPreferences', preferencesSchema, 'userPreferences');
}
export type Preferences = InferSchemaType<typeof preferencesSchema>;

/* ---------- tracking logs ---------- */
const waterSchema = new Schema(
  {
    userId: userRef,
    amountMl: { type: Number, required: true, min: 1, max: 3000 },
    loggedAt: { type: Date, required: true },
    localDate,
    source: { type: String, enum: ['manual', 'assistant', 'reminder', 'seed'], default: 'manual' },
  },
  options,
);
waterSchema.index({ userId: 1, localDate: 1 });
waterSchema.index({ userId: 1, loggedAt: -1 });
export const WaterLog = (mongoose.models.WaterLog as ReturnType<typeof defineWaterLog>) ?? defineWaterLog();
function defineWaterLog() {
  return mongoose.model('WaterLog', waterSchema, 'waterLogs');
}

const sessionSchema = new Schema(
  {
    userId: userRef,
    clientId: { type: String, required: true, maxlength: 64 },
    source: { type: String, enum: ['desktop', 'manual'], required: true },
    startedAt: { type: Date, required: true },
    endedAt: { type: Date, default: null },
    activeSeconds: { type: Number, default: 0, min: 0 },
    idleSeconds: { type: Number, default: 0, min: 0 },
    localDate,
  },
  options,
);
sessionSchema.index({ userId: 1, clientId: 1 }, { unique: true });
sessionSchema.index({ userId: 1, localDate: 1 });
sessionSchema.index({ userId: 1, startedAt: -1 });
export const ScreenTimeSession = (mongoose.models.ScreenTimeSession as ReturnType<typeof defineScreenTimeSession>) ?? defineScreenTimeSession();
function defineScreenTimeSession() {
  return mongoose.model('ScreenTimeSession', sessionSchema, 'screenTimeSessions');
}

const appUsageSchema = new Schema(
  {
    userId: userRef,
    sessionId: { type: Schema.Types.ObjectId, ref: 'ScreenTimeSession', required: true },
    appName: { type: String, required: true, maxlength: 80 },
    category: { type: String, default: 'other' },
    seconds: { type: Number, required: true, min: 0 },
    localDate,
  },
  options,
);
appUsageSchema.index({ userId: 1, localDate: 1 });
appUsageSchema.index({ sessionId: 1, appName: 1 }, { unique: true });
export const AppUsageLog = (mongoose.models.AppUsageLog as ReturnType<typeof defineAppUsageLog>) ?? defineAppUsageLog();
function defineAppUsageLog() {
  return mongoose.model('AppUsageLog', appUsageSchema, 'appUsageLogs');
}

const eyeSchema = new Schema(
  {
    userId: userRef,
    status: { type: String, enum: ['completed', 'skipped', 'snoozed'], required: true },
    durationSeconds: { type: Number, default: 0, min: 0, max: 600 },
    at: { type: Date, required: true },
    localDate,
  },
  options,
);
eyeSchema.index({ userId: 1, localDate: 1 });
eyeSchema.index({ userId: 1, at: -1 });
export const EyeCareLog = (mongoose.models.EyeCareLog as ReturnType<typeof defineEyeCareLog>) ?? defineEyeCareLog();
function defineEyeCareLog() {
  return mongoose.model('EyeCareLog', eyeSchema, 'eyeCareLogs');
}

const activitySchema = new Schema(
  {
    userId: userRef,
    type: { type: String, enum: ACTIVITY_TYPES, required: true },
    durationMinutes: { type: Number, default: 0, min: 0, max: 1440 },
    steps: { type: Number, default: 0, min: 0, max: 100_000 },
    note: { type: String, maxlength: 200 },
    at: { type: Date, required: true },
    localDate,
  },
  options,
);
activitySchema.index({ userId: 1, localDate: 1 });
activitySchema.index({ userId: 1, at: -1 });
export const ActivityLog = (mongoose.models.ActivityLog as ReturnType<typeof defineActivityLog>) ?? defineActivityLog();
function defineActivityLog() {
  return mongoose.model('ActivityLog', activitySchema, 'activityLogs');
}

const sleepSchema = new Schema(
  {
    userId: userRef,
    sleepAt: { type: Date, required: true },
    wakeAt: { type: Date, required: true },
    durationMinutes: { type: Number, required: true, min: 1, max: 1440 },
    quality: { type: Number, min: 1, max: 5 },
    note: { type: String, maxlength: 200 },
    localDate,
  },
  options,
);
sleepSchema.index({ userId: 1, localDate: 1 });
sleepSchema.index({ userId: 1, wakeAt: -1 });
export const SleepLog = (mongoose.models.SleepLog as ReturnType<typeof defineSleepLog>) ?? defineSleepLog();
function defineSleepLog() {
  return mongoose.model('SleepLog', sleepSchema, 'sleepLogs');
}

const mealSchema = new Schema(
  {
    userId: userRef,
    mealType: { type: String, enum: MEAL_TYPES, required: true },
    description: { type: String, maxlength: 200, default: '' },
    healthy: { type: Boolean },
    at: { type: Date, required: true },
    localDate,
  },
  options,
);
mealSchema.index({ userId: 1, localDate: 1 });
mealSchema.index({ userId: 1, at: -1 });
export const MealLog = (mongoose.models.MealLog as ReturnType<typeof defineMealLog>) ?? defineMealLog();
function defineMealLog() {
  return mongoose.model('MealLog', mealSchema, 'mealLogs');
}

/* ---------- reminders ---------- */
const scheduleSchema = new Schema(
  {
    kind: { type: String, enum: ['once', 'daily', 'weekly', 'interval'], required: true },
    time: hhmm,
    date: String,
    days: { type: [Number], default: undefined },
    intervalMinutes: { type: Number, min: 5, max: 1440 },
    windowStart: hhmm,
    windowEnd: hhmm,
  },
  { _id: false },
);

const reminderSchema = new Schema(
  {
    userId: userRef,
    type: { type: String, enum: REMINDER_TYPES, required: true },
    title: { type: String, required: true, maxlength: 100 },
    message: { type: String, maxlength: 240, default: '' },
    schedule: { type: scheduleSchema, required: true },
    enabled: { type: Boolean, default: true },
    voice: { type: Boolean, default: true },
    systemKey: { type: String },
    source: { type: String, enum: ['user', 'assistant', 'system'], default: 'user' },
    nextTriggerAt: { type: Date, default: null },
    snoozedUntil: { type: Date, default: null },
    lastTriggeredAt: { type: Date, default: null },
  },
  options,
);
reminderSchema.index({ enabled: 1, nextTriggerAt: 1 });
reminderSchema.index({ userId: 1, nextTriggerAt: 1 });
reminderSchema.index(
  { userId: 1, systemKey: 1 },
  { unique: true, partialFilterExpression: { systemKey: { $type: 'string' } } },
);
export const Reminder = (mongoose.models.Reminder as ReturnType<typeof defineReminder>) ?? defineReminder();
function defineReminder() {
  return mongoose.model('Reminder', reminderSchema, 'reminders');
}
export type ReminderDoc = InstanceType<typeof Reminder>;

const historySchema = new Schema(
  {
    userId: userRef,
    reminderId: { type: Schema.Types.ObjectId, ref: 'Reminder', required: true },
    type: { type: String, enum: REMINDER_TYPES, required: true },
    title: String,
    status: { type: String, enum: ['triggered', 'completed', 'snoozed', 'dismissed', 'missed'], required: true },
    at: { type: Date, required: true },
    localDate,
  },
  options,
);
historySchema.index({ userId: 1, localDate: 1 });
historySchema.index({ userId: 1, at: -1 });
export const ReminderHistory = (mongoose.models.ReminderHistory as ReturnType<typeof defineReminderHistory>) ?? defineReminderHistory();
function defineReminderHistory() {
  return mongoose.model('ReminderHistory', historySchema, 'reminderHistory');
}

const notificationSchema = new Schema(
  {
    userId: userRef,
    reminderId: { type: Schema.Types.ObjectId, ref: 'Reminder' },
    type: { type: String, default: 'custom' },
    title: { type: String, required: true },
    message: { type: String, default: '' },
    readAt: { type: Date, default: null },
    dismissedAt: { type: Date, default: null },
    actedAt: { type: Date, default: null },
  },
  options,
);
notificationSchema.index({ userId: 1, createdAt: -1 });
export const NotificationLog = (mongoose.models.NotificationLog as ReturnType<typeof defineNotificationLog>) ?? defineNotificationLog();
function defineNotificationLog() {
  return mongoose.model('NotificationLog', notificationSchema, 'notificationLogs');
}

/* ---------- assistant ---------- */
const conversationSchema = new Schema(
  {
    userId: userRef,
    title: { type: String, maxlength: 80 },
    language: { type: String, enum: ['en', 'ta'], default: 'en' },
    lastMessageAt: { type: Date, required: true },
    expiresAt: { type: Date },
  },
  options,
);
conversationSchema.index({ userId: 1, lastMessageAt: -1 });
conversationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const Conversation = (mongoose.models.Conversation as ReturnType<typeof defineConversation>) ?? defineConversation();
function defineConversation() {
  return mongoose.model('Conversation', conversationSchema, 'conversations');
}

const actionSchema = new Schema(
  {
    type: { type: String, required: true },
    params: { type: Schema.Types.Mixed, required: true },
    summary: String,
    status: { type: String, enum: ['pending', 'confirmed', 'rejected'], default: 'pending' },
  },
  { _id: false },
);

const messageSchema = new Schema(
  {
    userId: userRef,
    conversationId: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true, maxlength: 6000 },
    source: { type: String, enum: ['text', 'voice'], default: 'text' },
    provider: { type: String, enum: ['rules', 'model', 'safety', 'fallback'] },
    action: { type: actionSchema, default: undefined },
    expiresAt: { type: Date },
  },
  options,
);
messageSchema.index({ conversationId: 1, createdAt: 1 });
messageSchema.index({ userId: 1 });
messageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const ConversationMessage = (mongoose.models.ConversationMessage as ReturnType<typeof defineConversationMessage>) ?? defineConversationMessage();
function defineConversationMessage() {
  return mongoose.model('ConversationMessage', messageSchema, 'conversationMessages');
}

const insightSchema = new Schema(
  {
    userId: userRef,
    period: { type: String, enum: ['daily', 'weekly'], required: true },
    periodStart: localDate,
    periodEnd: localDate,
    score: { type: Number, default: null },
    narrative: { type: String, default: '' },
    insights: { type: [Schema.Types.Mixed], default: [] },
    metrics: { type: Schema.Types.Mixed },
  },
  { timestamps: true, minimize: false },
);
insightSchema.index({ userId: 1, period: 1, periodStart: 1 }, { unique: true });
export const WellnessInsight = (mongoose.models.WellnessInsight as ReturnType<typeof defineWellnessInsight>) ?? defineWellnessInsight();
function defineWellnessInsight() {
  return mongoose.model('WellnessInsight', insightSchema, 'wellnessInsights');
}

/** Every collection keyed by userId, for data export, account deletion and retention. */
export const userOwnedModels = [
  UserPreferences, WaterLog, ScreenTimeSession, AppUsageLog, EyeCareLog, ActivityLog, SleepLog,
  MealLog, Reminder, ReminderHistory, NotificationLog, Conversation, ConversationMessage, WellnessInsight,
];
