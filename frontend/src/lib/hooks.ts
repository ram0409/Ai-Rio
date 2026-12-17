'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { api, put } from './api';
import type { Preferences } from './types';

export const useApi = <T,>(path: string, options: { refetchInterval?: number; enabled?: boolean } = {}) =>
  useQuery<T>({ queryKey: [path], queryFn: () => api<T>(path), ...options });

/** A write that reports its outcome and refreshes whatever is on screen. */
export function useAction<V = void, R = unknown>(
  run: (variables: V) => Promise<{ data: R; message: string }>,
  options: { quiet?: boolean; onSuccess?: (data: R) => void } = {},
) {
  const queries = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: ({ data, message }) => {
      if (!options.quiet && message !== 'OK') toast.success(message);
      options.onSuccess?.(data);
      return queries.invalidateQueries();
    },
    onError: (error) => void toast.error(error.message),
  });
}

export function usePreferences() {
  const query = useApi<Preferences>('/users/preferences');
  const update = useAction<Record<string, unknown>, Preferences>((patch) => put('/users/preferences', patch));
  return { ...query, prefs: query.data, update };
}

/** Re-renders on a timer, for clocks and countdowns. Returns null until mounted. */
export function useNow(everyMs = 1000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const timer = setInterval(() => setNow(new Date()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
