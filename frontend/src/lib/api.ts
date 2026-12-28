/** Small API client. The access token lives in memory; the refresh token is an httpOnly cookie. */
import type { User } from './types';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: { field?: string; message?: string }[] = [],
  ) {
    super(message);
  }
}

let accessToken: string | null = null;
let onSignedOut: () => void = () => {};
export const setAccessToken = (token: string | null) => (accessToken = token);
export const getAccessToken = () => accessToken;
export const setSignedOutHandler = (handler: () => void) => (onSignedOut = handler);

async function raw(path: string, init: RequestInit) {
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'healthmate');
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);
  try {
    return await fetch(`/api/v1${path}`, { ...init, headers, credentials: 'include' });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection.');
  }
}

async function parse<T>(response: Response): Promise<{ data: T; message: string }> {
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    const fallback = response.status >= 500 ? 'The server is unavailable. Try again shortly.' : 'Request failed';
    throw new ApiError(response.status, body?.message ?? fallback, body?.errors ?? []);
  }
  return body;
}

let refreshing: Promise<User | null> | null = null;

/** Rotates the session. Calls are serialised across tabs because each refresh token works once. */
export function refreshSession(): Promise<User | null> {
  refreshing ??= (async () => {
    const run = async () => {
      const response = await raw('/auth/refresh', { method: 'POST' });
      if (response.status === 401 || response.status === 403) return null;
      const { data } = await parse<{ accessToken: string; user: User }>(response);
      accessToken = data.accessToken;
      return data.user;
    };
    return 'locks' in navigator ? await navigator.locks.request('hm-refresh', run) : run();
  })().finally(() => (refreshing = null));
  return refreshing;
}

export async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; headers?: Record<string, string> } = {},
): Promise<{ data: T; message: string }> {
  const isBlob = typeof Blob !== 'undefined' && options.body instanceof Blob;
  const init: RequestInit = {
    method: options.method ?? 'GET',
    headers: {
      ...(options.body !== undefined && !isBlob && { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
    body: options.body === undefined ? undefined : isBlob ? (options.body as Blob) : JSON.stringify(options.body),
  };
  let response = await raw(path, init);
  const isCredentialCall = /^\/auth\/(login|register|refresh|reset-password)/.test(path);
  if (response.status === 401 && !isCredentialCall) {
    if (await refreshSession()) response = await raw(path, init);
    else {
      accessToken = null;
      onSignedOut();
    }
  }
  return parse<T>(response);
}

/** Spoken audio for a reply, or null when the server has no voice service. */
export async function fetchSpeech(text: string, gender: string): Promise<Blob | null> {
  const init = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 1000), gender }) };
  let response = await raw('/ai/voice/speech', init);
  if (response.status === 401 && (await refreshSession())) response = await raw('/ai/voice/speech', init);
  return response.ok ? response.blob() : null;
}

export const api = async <T>(path: string) => (await request<T>(path)).data;
export const post = <T>(path: string, body: unknown = {}) => request<T>(path, { method: 'POST', body });
export const put = <T>(path: string, body: unknown) => request<T>(path, { method: 'PUT', body });
export const del = <T>(path: string, body?: unknown) => request<T>(path, { method: 'DELETE', body });

export async function download(path: string, filename: string) {
  let response = await raw(path, {});
  if (response.status === 401 && (await refreshSession())) response = await raw(path, {});
  if (!response.ok) throw new ApiError(response.status, 'Download failed');
  const url = URL.createObjectURL(await response.blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  URL.revokeObjectURL(url);
}
