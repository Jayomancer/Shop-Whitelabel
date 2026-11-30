import { useSyncExternalStore } from 'react';

/** True on screens where the cart sits below the items (see the 1000px rules in styles.css). */
const query = () => window.matchMedia('(max-width: 1000px)');

export function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const list = query();
      list.addEventListener('change', changed);
      return () => list.removeEventListener('change', changed);
    },
    () => query().matches,
  );
}
