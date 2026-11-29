/** Which online orders are new since this device last looked. */
export interface Arrival {
  id: string;
  orderNo: string;
  customerName: string;
  total: number;
  status: string;
}

export const SEEN_LIMIT = 300;

/**
 * `seen` is null the first time a device checks: everything is remembered and nothing is announced.
 * Only orders still waiting are announced.
 */
export function newArrivals(latest: Arrival[], seen: string[] | null): { fresh: Arrival[]; seen: string[] } {
  const known = new Set(seen ?? []);
  const unseen = latest.filter((o) => !known.has(o.id));
  return {
    fresh: seen === null ? [] : unseen.filter((o) => o.status === 'pending'),
    seen: [...(seen ?? []), ...unseen.map((o) => o.id)].slice(-SEEN_LIMIT),
  };
}

export interface AlertPrefs {
  sound: boolean;
  desktop: boolean;
}

export function alertPrefs(value: unknown): AlertPrefs {
  const saved = (value && typeof value === 'object' ? value : {}) as Partial<AlertPrefs>;
  return { sound: saved.sound !== false, desktop: saved.desktop === true };
}
