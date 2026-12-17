import { useQuery, useMutation, useQueryClient, QueryClient } from '@tanstack/react-query';
import { api, extractError } from '@/services/api';
import { API_PATHS } from '@/constants';
import type { User, Preferences, Dashboard, ReminderBody, Reminder, ChatMessage, AIStatus } from '@/types';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30000, retry: 1 },
    mutations: { retry: 1 },
  },
});

const handle = <T>(promise: Promise<any>) =>
  promise.then(({ data }) => data as T).catch((err) => {
    throw extractError(err);
  });

export const authService = {
  register: (payload: { fullName: string; email: string; password: string }) =>
    handle<{ user: User; tokens: { accessToken: string; refreshToken: string } }>(
      api.post(API_PATHS.AUTH.REGISTER, payload),
    ),
  login: (payload: { email: string; password: string }) =>
    handle<{ user: User; tokens: { accessToken: string; refreshToken: string } }>(
      api.post(API_PATHS.AUTH.LOGIN, payload),
    ),
  refresh: () => handle<{ data: { accessToken: string; refreshToken: string } }>(api.post(API_PATHS.AUTH.REFRESH, {})),
  logout: () => handle(api.post(API_PATHS.AUTH.LOGOUT)),
  profile: () => handle<User>(api.get(API_PATHS.USERS.PROFILE)),
  onboarding: (payload: any) => handle<User>(api.post(API_PATHS.USERS.ONBOARDING, payload)),
};

export const dashboardService = {
  get: () => handle<Dashboard>(api.get(API_PATHS.DASHBOARD)),
};

export const waterService = {
  log: (amountMl: number, loggedAt?: string) =>
    handle(api.post(API_PATHS.WATER.LOG, { amountMl, loggedAt })),
  today: () => handle(api.get(API_PATHS.WATER.TODAY)),
  history: (params?: { page?: number; limit?: number }) =>
    handle(api.get(API_PATHS.WATER.HISTORY, { params })),
  goal: (payload: { dailyTargetMl?: number; reminderIntervalMinutes?: number; reminderEnabled?: boolean }) =>
    handle(api.put(API_PATHS.WATER.GOAL, payload)),
  delete: (id: string) => handle(api.delete(API_PATHS.WATER.DELETE(id))),
};

export const screenTimeService = {
  session: (payload: any) => handle(api.post(API_PATHS.SCREEN_TIME.SESSION, payload)),
  today: () => handle(api.get(API_PATHS.SCREEN_TIME.TODAY)),
  history: (params?: any) => handle(api.get(API_PATHS.SCREEN_TIME.HISTORY, { params })),
  appUsage: (params?: any) => handle(api.get(API_PATHS.SCREEN_TIME.APP_USAGE, { params })),
  idle: (payload: { startedAt: string; endedAt: string }) =>
    handle(api.post(API_PATHS.SCREEN_TIME.IDLE, payload)),
};

export const eyeCareService = {
  settings: () => handle(api.get(API_PATHS.EYE_CARE.SETTINGS)),
  update: (payload: any) => handle(api.put(API_PATHS.EYE_CARE.UPDATE_SETTINGS, payload)),
  break: (payload: { status: string; durationSeconds?: number; snoozeMinutes?: number }) =>
    handle(api.post(API_PATHS.EYE_CARE.BREAK, payload)),
  history: (params?: any) => handle(api.get(API_PATHS.EYE_CARE.HISTORY, { params })),
};

export const activityService = {
  log: (payload: any) => handle(api.post(API_PATHS.ACTIVITY.LOG, payload)),
  today: () => handle(api.get(API_PATHS.ACTIVITY.TODAY)),
  history: (params?: any) => handle(api.get(API_PATHS.ACTIVITY.HISTORY, { params })),
  break: (payload: any) => handle(api.post(API_PATHS.ACTIVITY.BREAK, payload)),
  delete: (id: string) => handle(api.delete(API_PATHS.ACTIVITY.DELETE(id))),
};

export const sleepService = {
  log: (payload: any) => handle(api.post(API_PATHS.SLEEP.LOG, payload)),
  today: () => handle(api.get(API_PATHS.SLEEP.TODAY)),
  history: (params?: any) => handle(api.get(API_PATHS.SLEEP.HISTORY, { params })),
  summary: (params?: any) => handle(api.get(API_PATHS.SLEEP.SUMMARY, { params })),
  delete: (id: string) => handle(api.delete(API_PATHS.SLEEP.DELETE(id))),
};

export const mealsService = {
  log: (payload: any) => handle(api.post(API_PATHS.MEALS.LOG, payload)),
  today: () => handle(api.get(API_PATHS.MEALS.TODAY)),
  history: (params?: any) => handle(api.get(API_PATHS.MEALS.HISTORY, { params })),
  schedule: (payload: any) => handle(api.put(API_PATHS.MEALS.SCHEDULE, payload)),
  suggestions: (params?: { mealType?: string }) =>
    handle(api.get(API_PATHS.MEALS.SUGGESTIONS, { params })),
  delete: (id: string) => handle(api.delete(API_PATHS.MEALS.DELETE(id))),
};

export const remindersService = {
  list: (params?: { type?: string; page?: number; limit?: number }) =>
    handle(api.get(API_PATHS.REMINDERS.LIST, { params })),
  create: (payload: ReminderBody) => handle<Reminder>(api.post(API_PATHS.REMINDERS.CREATE, payload)),
  get: (id: string) => handle<Reminder>(api.get(API_PATHS.REMINDERS.DETAIL(id))),
  update: (id: string, payload: Partial<ReminderBody>) =>
    handle<Reminder>(api.put(API_PATHS.REMINDERS.DETAIL(id), payload)),
  delete: (id: string) => handle(api.delete(API_PATHS.REMINDERS.DETAIL(id))),
  snooze: (id: string, minutes: number) =>
    handle(api.post(API_PATHS.REMINDERS.SNOOZE(id), { minutes })),
  complete: (id: string) => handle(api.post(API_PATHS.REMINDERS.COMPLETE(id))),
  dismiss: (id: string) => handle(api.post(API_PATHS.REMINDERS.DISMISS(id))),
  history: (params?: any) => handle(api.get(API_PATHS.REMINDERS.HISTORY, { params })),
};

export const notificationsService = {
  list: (params?: any) => handle(api.get(API_PATHS.NOTIFICATIONS.LIST, { params })),
  readAll: () => handle(api.post(API_PATHS.NOTIFICATIONS.READ_ALL)),
  dismiss: (id: string) => handle(api.post(API_PATHS.NOTIFICATIONS.DISMISS(id))),
};

export const insightsService = {
  daily: (params?: { date?: string }) =>
    handle(api.get(API_PATHS.INSIGHTS.DAILY, { params })),
  weekly: (params?: { date?: string }) =>
    handle(api.get(API_PATHS.INSIGHTS.WEEKLY, { params })),
  generate: (payload: { period: 'daily' | 'weekly'; date?: string; useAi?: boolean }) =>
    handle(api.post(API_PATHS.INSIGHTS.GENERATE, payload)),
};

export const aiService = {
  chat: (payload: { message: string; conversationId?: string; language?: string }) =>
    handle(api.post(API_PATHS.AI.CHAT, payload)),
  voiceResponse: (payload: { transcript: string; conversationId?: string; language?: string }) =>
    handle(api.post(API_PATHS.AI.VOICE_RESPONSE, payload)),
  transcription: (uri: string, language?: string) => {
    const form = new FormData();
    form.append('file', { uri, name: 'speech.webm', type: 'audio/webm' } as any);
    if (language) form.append('language', language);
    return handle(api.post(API_PATHS.AI.TRANSCRIPTION, form, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  status: () => handle<AIStatus>(api.get(API_PATHS.AI.STATUS)),
  models: () => handle(api.get(API_PATHS.AI.MODELS)),
  conversations: (params?: any) => handle(api.get(API_PATHS.AI.CONVERSATIONS, { params })),
  action: (id: string, decision: 'confirm' | 'reject') =>
    handle(api.post(API_PATHS.AI.ACTIONS(id), { decision })),
};

export const historyService = {
  get: (params?: any) => handle(api.get(API_PATHS.HISTORY, { params })),
};

export const useQueryHelpers = {
  useDashboard: () => useQuery({ queryKey: ['dashboard'], queryFn: dashboardService.get }),
  useWaterToday: () => useQuery({ queryKey: ['water', 'today'], queryFn: waterService.today }),
  useScreenToday: () => useQuery({ queryKey: ['screen', 'today'], queryFn: screenTimeService.today }),
  useEyeSettings: () => useQuery({ queryKey: ['eye', 'settings'], queryFn: eyeCareService.settings }),
  useActivityToday: () => useQuery({ queryKey: ['activity', 'today'], queryFn: activityService.today }),
  useSleepToday: () => useQuery({ queryKey: ['sleep', 'today'], queryFn: sleepService.today }),
  useMealsToday: () => useQuery({ queryKey: ['meals', 'today'], queryFn: mealsService.today }),
  useReminders: (params?: any) =>
    useQuery({ queryKey: ['reminders', params], queryFn: () => remindersService.list(params) }),
  useAIStatus: () => useQuery({ queryKey: ['ai', 'status'], queryFn: aiService.status }),
};
