import { useCallback, useEffect, useState } from 'react';
import { errorText } from '../core/format';

/** Loads data when a screen opens; `reload` fetches it again. `load` must be a stable function. */
export function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try {
      setData(await load());
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [load]);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, error, reload };
}
