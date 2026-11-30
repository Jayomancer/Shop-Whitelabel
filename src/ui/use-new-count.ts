import { useEffect, useState } from 'react';

/** How many things are waiting, checked every minute and when changing screens. `counter` must be a stable function. */
export function useNewCount(active: boolean, screen: string, counter: () => Promise<number>): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active) return;
    // A failed check keeps the last number; the next one tries again.
    const check = () => void (document.visibilityState === 'visible' && counter().then(setCount, () => {}));
    check();
    const timer = window.setInterval(check, 60000);
    return () => window.clearInterval(timer);
  }, [active, screen, counter]);
  return active ? count : 0;
}
