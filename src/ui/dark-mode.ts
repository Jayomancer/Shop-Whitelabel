import { useEffect, useState } from 'react';
import { readDevice, writeDevice } from './device';

/** A choice kept on this device. `active` is false where dark colors should not apply. */
export function useDarkMode(active: boolean) {
  const [dark, setDark] = useState(() => readDevice<boolean>('dark', false));
  useEffect(() => {
    if (!active || !dark) return;
    document.documentElement.dataset.theme = 'dark';
    return () => void delete document.documentElement.dataset.theme;
  }, [active, dark]);
  return [dark, () => setDark((d) => (writeDevice('dark', !d), !d))] as const;
}
