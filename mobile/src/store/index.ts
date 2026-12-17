import { create } from 'zustand';
import { DashboardDay, Dashboard } from '@/types';

interface WellnessState {
  dashboard: Dashboard | null;
  today: DashboardDay | null;
  setDashboard: (data: Dashboard) => void;
  setToday: (data: DashboardDay) => void;
  clear: () => void;
}

export const useWellnessStore = create<WellnessState>((set) => ({
  dashboard: null,
  today: null,
  setDashboard: (data) => set({ dashboard: data }),
  setToday: (data) => set({ today: data }),
  clear: () => set({ dashboard: null, today: null }),
}));

interface RemindersState {
  list: any[];
  setList: (list: any[]) => void;
}

export const useRemindersStore = create<RemindersState>((set) => ({
  list: [],
  setList: (list) => set({ list }),
}));

interface VoiceState {
  isListening: boolean;
  isSpeaking: boolean;
  setListening: (v: boolean) => void;
  setSpeaking: (v: boolean) => void;
}

export const useVoiceStore = create<VoiceState>((set) => ({
  isListening: false,
  isSpeaking: false,
  setListening: (v) => set({ isListening: v }),
  setSpeaking: (v) => set({ isSpeaking: v }),
}));

interface OfflineState {
  pendingWater: number;
  pendingActivities: any[];
  lastSync: string | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'offline' | 'error';
  setPendingWater: (v: number) => void;
  addPendingActivity: (a: any) => void;
  setLastSync: (v: string | null) => void;
  setSyncStatus: (v: 'idle' | 'syncing' | 'synced' | 'offline' | 'error') => void;
}

export const useOfflineStore = create<OfflineState>((set) => ({
  pendingWater: 0,
  pendingActivities: [],
  lastSync: null,
  syncStatus: 'idle',
  setPendingWater: (v) => set({ pendingWater: v }),
  addPendingActivity: (a) => set((s) => ({ pendingActivities: [...s.pendingActivities, a] })),
  setLastSync: (v) => set({ lastSync: v }),
  setSyncStatus: (v) => set({ syncStatus: v }),
}));
