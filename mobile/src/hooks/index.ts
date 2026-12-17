import { useState, useCallback, useEffect } from 'react';
import { Alert } from 'react-native';

export function useAsync<T>(fn: (...args: any[]) => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const execute = useCallback(async (...args: any[]) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fn(...args);
      setData(result);
      return result;
    } catch (err: any) {
      const msg = err?.message || 'Something went wrong';
      setError(msg);
      return null;
    } finally {
      setLoading(false);
    }
  }, [fn]);

  return { data, loading, error, execute };
}

export function useToast() {
  const show = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    Alert.alert(type === 'error' ? 'Error' : type === 'success' ? 'Success' : 'Info', message);
  };
  return { show };
}

export function useInterval(callback: () => void, delay: number | null) {
  useEffect(() => {
    if (!delay) return;
    const id = setInterval(callback, delay);
    return () => clearInterval(id);
  }, [callback, delay]);
}
