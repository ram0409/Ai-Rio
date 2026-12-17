export type User = {
  id: string;
  fullName: string;
  email: string;
  age?: number;
  occupation?: string;
  avatarUrl?: string;
  language: 'en' | 'ta';
  createdAt: string;
  updatedAt: string;
};

export type Preferences = {
  id: string;
  userId: string;
  timezone: string;
  language: 'en' | 'ta';
  waterTargetMl: number;
  sleepTargetHours: number;
  sleepTime?: string;
  wakeTime?: string;
  workStart?: string;
  workEnd?: string;
  workDays?: number[];
  dietPreference?: 'vegan' | 'vegetarian' | 'any';
  voice: {
    muted: boolean;
    autoSpeak: boolean;
    rate: number;
    volume: number;
    inputEngine: 'browser' | 'whisper';
  };
  reminders: Record<string, { enabled: boolean; intervalMinutes?: number }>;
  eyeCare: {
    durationSeconds: number;
    blinkReminder: boolean;
  };
  notifications: {
    browser: boolean;
    voice: boolean;
    quietHours: { enabled: boolean; start: string; end: string };
  };
  privacy: {
    screenTimeConsent: boolean;
    appTrackingConsent: boolean;
    microphoneConsent: boolean;
  };
};

export type ChatMessage = {
  _id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  action?: {
    summary: string;
    status: 'pending' | 'confirmed' | 'rejected' | 'cancelled';
    type?: string;
  };
};

export type Conversation = {
  _id: string;
  title: string;
  lastMessageAt: string;
};

export type AIStatus = {
  provider: string;
  model: string;
  available: boolean;
  modelInstalled: boolean;
  transcription: boolean;
};

export type ReminderType =
  | 'water' | 'eye' | 'stand' | 'stretch' | 'walk' | 'meal' | 'sleep' | 'custom';

export type Reminder = {
  id: string;
  userId: string;
  type: ReminderType;
  title: string;
  message: string;
  schedule: any;
  enabled: boolean;
  voice: boolean;
  source: 'user' | 'assistant';
  systemKey?: string | null;
  nextTriggerAt: string | null;
  snoozedUntil: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ReminderHistory = {
  id: string;
  userId: string;
  reminderId: string;
  title: string;
  status: 'sent' | 'completed' | 'snoozed' | 'dismissed';
  at: string;
};

export type WaterLog = {
  id: string;
  userId: string;
  amountMl: number;
  loggedAt: string;
  localDate: string;
  source: 'manual' | 'assistant' | 'reminder';
  createdAt: string;
};

export type ScreenTimeSession = {
  id: string;
  userId: string;
  clientId: string;
  source: string;
  startedAt: string;
  endedAt: string | null;
  activeSeconds: number;
  idleSeconds: number;
  localDate: string;
};

export type AppUsageRow = {
  appName: string;
  category: string;
  seconds: number;
};

export type ScreenTimeToday = {
  totalSeconds: number;
  activeSeconds: number;
  idleSeconds: number;
  breakCount: number;
  breakMinutes: number;
  currentStretchSeconds: number;
  timerStartedAt: string | null;
  desktopConnected: boolean;
  trackingConsent: boolean;
  appTrackingConsent: boolean;
  breaks: any[];
};

export type EyeCareLog = {
  id: string;
  userId: string;
  status: 'completed' | 'skipped' | 'snoozed';
  durationSeconds: number;
  at: string;
  localDate: string;
  createdAt: string;
};

export type ActivityLog = {
  id: string;
  userId: string;
  type: 'stand' | 'stretch' | 'walk' | 'exercise' | 'steps' | 'break';
  durationMinutes: number;
  steps: number;
  note: string;
  at: string;
  localDate: string;
  createdAt: string;
};

export type SleepLog = {
  id: string;
  userId: string;
  sleepAt: string;
  wakeAt: string;
  quality?: number;
  note?: string;
  durationMinutes: number;
  localDate: string;
  createdAt: string;
};

export type MealLog = {
  id: string;
  userId: string;
  mealType: 'breakfast' | 'lunch' | 'dinner' | 'snack';
  description: string;
  healthy?: boolean;
  at: string;
  localDate: string;
  createdAt: string;
};

export type NotificationLog = {
  id: string;
  userId: string;
  title: string;
  body: string;
  reminderId: string | null;
  readAt: string | null;
  dismissedAt: string | null;
  actedAt: string | null;
  createdAt: string;
};

export type WellnessInsight = {
  id: string;
  userId: string;
  period: 'daily' | 'weekly';
  periodStart: string;
  score: number;
  insights: string[];
  narrative: string;
  generatedAt: string | null;
};

export type DashboardDay = {
  date: string;
  score: number | null;
  waterMl: number;
  waterTargetMl: number;
  screenSeconds: number;
  sleepMinutes: number | null;
  breaks: number;
  walkMinutes: number;
  steps: number;
  eyeCompleted: number;
  eyeSkipped: number;
  habitsCompleted: number;
  remindersCompleted: number;
};

export type Dashboard = {
  greeting: string;
  firstName: string;
  today: DashboardDay;
  sittingSeconds: number | null;
  eyeBreak: {
    enabled: boolean;
    nextAt: string | null;
    lastAt: string | null;
  };
  sleepTargetHours: number;
  upcoming: Reminder[];
  recent: any[];
  week: DashboardDay[];
  recommendations: string[];
};

export type ApiResponse<T = any> = {
  success: boolean;
  message: string;
  data: T;
  errors?: any[];
};

export type Paged<T> = {
  items: T[];
  page: number;
  limit: number;
  total: number;
  pages: number;
};

export type TodayMetrics = {
  waterMl: number;
  waterTargetMl: number;
  screenSeconds: number;
  sleepMinutes: number | null;
  breaks: number;
  walkMinutes: number;
  steps: number;
  eyeCompleted: number;
  habitsCompleted: number;
  remindersCompleted: number;
};

export type ReminderBody = {
  type: ReminderType;
  title: string;
  message: string;
  schedule: any;
  enabled?: boolean;
  voice?: boolean;
};

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};
