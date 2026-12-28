export interface User {
  id: string;
  email: string;
  fullName: string;
  age: number | null;
  occupation: string;
  emailVerified: boolean;
  onboardingCompleted: boolean;
  createdAt: string;
}

export interface Preferences {
  language: 'en' | 'ta';
  timezone: string;
  workStart: string;
  workEnd: string;
  workDays: number[];
  wakeTime: string;
  sleepTime: string;
  waterTargetMl: number;
  sleepTargetHours: number;
  reminders: Record<'water' | 'eye' | 'stand' | 'stretch' | 'walk', { enabled: boolean; intervalMinutes: number }> & {
    meals: { enabled: boolean };
    sleep: { enabled: boolean };
  };
  eyeCare: { durationSeconds: number; blinkReminder: boolean };
  mealSchedule: Record<'breakfast' | 'lunch' | 'dinner' | 'snack', { enabled: boolean; time: string }>;
  quietHours: { enabled: boolean; start: string; end: string };
  notifications: { browser: boolean; desktop: boolean; voice: boolean };
  voice: { gender: 'female' | 'male'; muted: boolean; volume: number; rate: number; autoSpeak: boolean; inputEngine: 'browser' | 'whisper' };
  ai: { model: string; useHealthContext: boolean };
  privacy: { screenTimeConsent: boolean; appTrackingConsent: boolean; keepConversations: boolean; retentionDays: number };
  quickWaterMl: number[];
  quickActivities: QuickActivity[];
  breakMinutes: number;
  theme: 'dark' | 'light' | 'system';
  dietPreference: 'any' | 'vegetarian' | 'vegan';
}

export interface QuickActivity {
  label: string;
  type: 'stand' | 'stretch' | 'walk' | 'exercise';
  durationMinutes: number;
}

export type ReminderType = 'water' | 'eye' | 'stretch' | 'stand' | 'walk' | 'food' | 'sleep' | 'custom';

export interface Schedule {
  kind: 'once' | 'daily' | 'weekly' | 'interval';
  time?: string;
  date?: string;
  days?: number[];
  intervalMinutes?: number;
  windowStart?: string;
  windowEnd?: string;
}

export interface Reminder {
  _id: string;
  type: ReminderType;
  title: string;
  message: string;
  schedule: Schedule;
  enabled: boolean;
  voice: boolean;
  systemKey?: string;
  source: 'user' | 'assistant' | 'system';
  nextTriggerAt: string | null;
  snoozedUntil: string | null;
}

export interface Notification {
  _id: string;
  reminderId?: string;
  type: ReminderType;
  title: string;
  message: string;
  createdAt: string;
  readAt: string | null;
  actedAt: string | null;
}

export interface Page<T> {
  items: T[];
  page: number;
  pages: number;
  total: number;
}

export interface DayMetrics {
  date: string;
  waterMl: number;
  waterTargetMl: number;
  screenSeconds: number;
  eyeCompleted: number;
  eyeSkipped: number;
  breaks: number;
  breakMinutes: number;
  walkMinutes: number;
  steps: number;
  sleepMinutes: number | null;
  meals: number;
  remindersCompleted: number;
  habitsCompleted: number;
  score: number | null;
  scoreParts: Record<string, number>;
}

export interface TimelineItem {
  _id: string;
  kind: 'water' | 'eye' | 'activity' | 'sleep' | 'meal' | 'reminder';
  at: string;
  amountMl?: number;
  status?: string;
  activity?: string;
  durationMinutes?: number;
  steps?: number;
  quality?: number;
  mealType?: string;
  description?: string;
  title?: string;
}

export interface Insight {
  category: string;
  tone: 'good' | 'info' | 'attention';
  title: string;
  detail: string;
}

export interface Dashboard {
  greeting: string;
  firstName: string;
  today: DayMetrics;
  sittingSeconds: number | null;
  eyeBreak: { enabled: boolean; nextAt: string | null; lastAt: string | null };
  sleepTargetHours: number;
  upcoming: Reminder[];
  recent: TimelineItem[];
  week: { date: string; score: number | null; waterMl: number; screenSeconds: number; sleepMinutes: number | null }[];
  recommendations: Insight[];
}

export interface Report {
  period: 'daily' | 'weekly';
  periodStart: string;
  periodEnd: string;
  score: number | null;
  metrics: Record<string, number | null>;
  insights: Insight[];
  days: DayMetrics[];
  narrative: string;
  generatedAt: string | null;
}

export interface ChatMessage {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  provider?: 'rules' | 'model' | 'safety' | 'fallback';
  action?: { type: string; summary: string; status: 'pending' | 'confirmed' | 'rejected' };
}
