export const COLORS = {
  dark: '#0f172a',
  darkSurface: '#111827',
  card: '#1e293b',
  cardElevated: '#1f2937',
  ink: '#f8fafc',
  muted: '#94a3b8',
  dim: '#64748b',
  border: '#334155',
  indicator: '#475569',
  indigo: '#6366f1',
  indigoHover: '#818cf8',
  blue: '#3b82f6',
  blueSoft: '#2563eb',
  purple: '#a855f7',
  purpleSoft: '#9333ea',
  electric: '#22d3ee',
  green: '#22c55e',
  greenSoft: '#16a34a',
  amber: '#f59e0b',
  danger: '#ef4444',
  dangerSoft: '#dc2626',
  warn: '#f59e0b',
  good: '#22c55e',
  gradientStart: '#0f172a',
  gradientEnd: '#1e1b4b',
};

export const GRADIENTS = {
  primary: ['#0f172a', '#1e1b4b'],
  indigo: ['#6366f1', '#a855f7'],
  blue: ['#3b82f6', '#22d3ee'],
  surface: ['#111827', '#1f2937'],
  orb: ['#6366f1', '#22d3ee'],
};

export const SPACING = { xs: 6, sm: 10, md: 16, lg: 24, xl: 32 };
export const BORDER_RADIUS = { sm: 10, md: 16, lg: 24, full: 999 };

export const LANGUAGES = [
  { code: 'en', label: 'English', locale: 'en-IN' },
  { code: 'ta', label: 'தமிழ் (Tamil)', locale: 'ta-IN' },
];

export const QUICK_WATER = [100, 200, 250, 500];

import type { ReminderType } from '@/types';

export const REMINDER_TYPES: { value: ReminderType; label: string; icon: string }[] = [
  { value: 'water', label: 'Water', icon: 'droplets' },
  { value: 'eye', label: 'Eye break', icon: 'eye' },
  { value: 'stand', label: 'Stand up', icon: 'arrow-up-circle' },
  { value: 'stretch', label: 'Stretch', icon: 'stretch' },
  { value: 'walk', label: 'Walking', icon: 'walk' },
  { value: 'meal', label: 'Meal', icon: 'utensils' },
  { value: 'sleep', label: 'Sleep', icon: 'moon' },
  { value: 'custom', label: 'Custom', icon: 'bell' },
];

export const SCREEN = {
  HOME: 'home',
  HEALTH: 'health',
  ASSISTANT: 'assistant',
  INSIGHTS: 'insights',
  PROFILE: 'profile',
} as const;

export const API_PATHS = {
  AUTH: {
    REGISTER: '/auth/register',
    LOGIN: '/auth/login',
    REFRESH: '/auth/refresh',
    LOGOUT: '/auth/logout',
  },
  USERS: {
    PROFILE: '/users/profile',
    ONBOARDING: '/users/onboarding',
  },
  AI: {
    CHAT: '/ai/chat',
    VOICE_RESPONSE: '/ai/voice/response',
    TRANSCRIPTION: '/ai/voice/transcription',
    STATUS: '/ai/status',
    MODELS: '/ai/models',
    CONVERSATIONS: '/ai/conversations',
    ACTIONS: (id: string) => `/ai/actions/${id}`,
  },
  WATER: {
    LOG: '/water/log',
    TODAY: '/water/today',
    HISTORY: '/water/history',
    GOAL: '/water/goal',
    DELETE: (id: string) => `/water/log/${id}`,
  },
  SCREEN_TIME: {
    SESSION: '/screen-time/session',
    TODAY: '/screen-time/today',
    HISTORY: '/screen-time/history',
    APP_USAGE: '/screen-time/app-usage',
    IDLE: '/screen-time/idle',
  },
  EYE_CARE: {
    SETTINGS: '/eye-care/settings',
    UPDATE_SETTINGS: '/eye-care/settings',
    BREAK: '/eye-care/break',
    HISTORY: '/eye-care/history',
  },
  ACTIVITY: {
    LOG: '/activity/log',
    TODAY: '/activity/today',
    HISTORY: '/activity/history',
    BREAK: '/activity/break',
    DELETE: (id: string) => `/activity/log/${id}`,
  },
  SLEEP: {
    LOG: '/sleep/log',
    TODAY: '/sleep/today',
    HISTORY: '/sleep/history',
    SUMMARY: '/sleep/summary',
    DELETE: (id: string) => `/sleep/log/${id}`,
  },
  MEALS: {
    LOG: '/meals/log',
    TODAY: '/meals/today',
    HISTORY: '/meals/history',
    SCHEDULE: '/meals/schedule',
    SUGGESTIONS: '/meals/suggestions',
    DELETE: (id: string) => `/meals/log/${id}`,
  },
  REMINDERS: {
    LIST: '/reminders',
    CREATE: '/reminders',
    DETAIL: (id: string) => `/reminders/${id}`,
    SNOOZE: (id: string) => `/reminders/${id}/snooze`,
    COMPLETE: (id: string) => `/reminders/${id}/complete`,
    DISMISS: (id: string) => `/reminders/${id}/dismiss`,
    HISTORY: '/reminders/history',
  },
  NOTIFICATIONS: {
    LIST: '/notifications',
    READ_ALL: '/notifications/read-all',
    DISMISS: (id: string) => `/notifications/${id}/dismiss`,
  },
  INSIGHTS: {
    DAILY: '/insights/daily',
    WEEKLY: '/insights/weekly',
    GENERATE: '/insights/generate',
  },
  DASHBOARD: '/dashboard',
  HISTORY: '/history',
} as const;

export const STORAGE_KEYS = {
  ACCESS_TOKEN: 'accessToken',
  REFRESH_TOKEN: 'refreshToken',
  USER: 'user',
  OFFLINE_QUEUE: 'offlineQueue',
  PENDING_WATER: 'pendingWater',
  PENDING_ACTIVITY: 'pendingActivity',
  DEVICE_ID: 'deviceId',
  LAST_SYNC: 'lastSync',
  THEME: 'theme',
  PUSH_TOKEN: 'pushToken',
} as const;

export const DEEP_LINKS = {
  WATER: 'healthmate://water',
  EYE_CARE: 'healthmate://eye-care',
  ACTIVITY: 'healthmate://activity',
  SLEEP: 'healthmate://sleep',
  MEALS: 'healthmate://meals',
  REMINDERS: 'healthmate://reminders',
  ASSISTANT: 'healthmate://assistant',
} as const;

export const SYNC_STATUS = {
  IDLE: 'idle',
  SYNCING: 'syncing',
  SYNCED: 'synced',
  OFFLINE: 'offline',
  ERROR: 'error',
} as const;
