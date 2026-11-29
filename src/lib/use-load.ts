import { useCallback, useEffect, useState } from 'react';

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** Load data on mount; `reload` fetches it again. `load` must be a stable function. */
export function useLoad<T>(load: () => Promise<T>, initial: T) {
  const [data, setData] = useState<T>(initial);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const reload = useCallback(async () => {
    try {
      setData(await load());
      setError('');
    } catch (e) {
      setError(errorText(e));
    } finally {
      setLoading(false);
    }
  }, [load]);
  useEffect(() => void reload(), [reload]);
  return { data, error, loading, reload };
}
