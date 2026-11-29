import { useEffect, useState } from 'react';
import { countNewTrades } from '../data/trade';

/** How many trade offers are waiting, checked every minute and when changing screens. */
export function useNewTrades(active: boolean, screen: string): number {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!active) return;
    // A failed check keeps the last number; the next one tries again.
    const check = () => void (document.visibilityState === 'visible' && countNewTrades().then(setCount, () => {}));
    check();
    const timer = window.setInterval(check, 60000);
    return () => window.clearInterval(timer);
  }, [active, screen]);
  return active ? count : 0;
}
