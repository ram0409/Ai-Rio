import * as SecureStore from 'expo-secure-store';

const PREFIX = 'hm_';

export const storage = {
  async get(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(`${PREFIX}${key}`);
  },
  async set(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(`${PREFIX}${key}`, value);
  },
  async delete(key: string): Promise<void> {
    await SecureStore.deleteItemAsync(`${PREFIX}${key}`);
  },
  async getItem(key: string): Promise<string | null> {
    return this.get(key);
  },
  async setItem(key: string, value: string): Promise<void> {
    await this.set(key, value);
  },
  async removeItem(key: string): Promise<void> {
    await this.delete(key);
  },
  async getObject<T>(key: string): Promise<T | null> {
    const raw = await this.get(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },
  async setObject<T>(key: string, value: T): Promise<void> {
    await this.set(key, JSON.stringify(value));
  },
  async clear(): Promise<void> {
    await SecureStore.deleteItemAsync(`${PREFIX}${STORAGE.ACCESS_TOKEN}`);
    await SecureStore.deleteItemAsync(`${PREFIX}${STORAGE.REFRESH_TOKEN}`);
    await SecureStore.deleteItemAsync(`${PREFIX}${STORAGE.USER}`);
  },
};

const STORAGE = {
  ACCESS_TOKEN: 'accessToken',
  REFRESH_TOKEN: 'refreshToken',
  USER: 'user',
} as const;

export default storage;
