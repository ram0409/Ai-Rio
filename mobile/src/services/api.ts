import axios, { AxiosError, InternalAxiosRequestConfig } from 'axios';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { storage } from '../storage';
import { API_PATHS, STORAGE_KEYS } from '@/constants';

const BACKEND_URL = process.env.BACKEND_URL ?? 'http://10.0.2.2:4000';

let accessToken: string | null = null;
let refreshToken: string | null = null;
let isRefreshing = false;
let refreshSubscribers: ((token: string) => void)[] = [];

const loadTokens = async () => {
  accessToken = await storage.get(STORAGE_KEYS.ACCESS_TOKEN);
  refreshToken = await storage.get(STORAGE_KEYS.REFRESH_TOKEN);
};

loadTokens();

const onTokenRefreshed = (token: string) => {
  refreshSubscribers.forEach((cb) => cb(token));
  refreshSubscribers = [];
};

const addSubscriber = (cb: (token: string) => void) => {
  refreshSubscribers.push(cb);
};

const api = axios.create({
  baseURL: BACKEND_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
});

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

api.interceptors.response.use(
  (res) => res,
  async (error: AxiosError) => {
    const originalRequest = error.config as InternalAxiosRequestConfig & { _retry?: boolean };
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      if (!refreshToken) return Promise.reject(error);
      if (!isRefreshing) {
        isRefreshing = true;
        refreshPromise = (async () => {
          try {
            const { data } = await axios.post<{ data: { accessToken: string; refreshToken: string } }>(
              `${BACKEND_URL}${API_PATHS.AUTH.REFRESH}`,
              {},
              { headers: { Cookie: `refresh_token=${refreshToken}` } },
            );
            const { accessToken: newAccess, refreshToken: newRefresh } = data.data;
            accessToken = newAccess;
            refreshToken = newRefresh;
            await storage.set(STORAGE_KEYS.ACCESS_TOKEN, newAccess);
            await storage.set(STORAGE_KEYS.REFRESH_TOKEN, newRefresh);
            onTokenRefreshed(newAccess);
            return newAccess;
          } catch {
            await storage.clear();
            accessToken = null;
            refreshToken = null;
            return null;
          } finally {
            isRefreshing = false;
          }
        })();
      }
      const token = await refreshPromise;
      if (!token) return Promise.reject(error);
      originalRequest.headers.Authorization = `Bearer ${token}`;
      return api(originalRequest);
    }
    return Promise.reject(error);
  },
);

export { api, addSubscriber, BACKEND_URL };

export type ApiError = {
  status?: number;
  message: string;
  errors?: any[];
};

export const extractError = (error: unknown): ApiError => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as any;
    return {
      status: error.response?.status,
      message: data?.message || error.message,
      errors: data?.errors,
    };
  }
  return { message: error instanceof Error ? error.message : 'Unknown error' };
};
