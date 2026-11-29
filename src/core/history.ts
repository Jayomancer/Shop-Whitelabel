/** Step-by-step undo for the page designer. */
export interface History<T> {
  past: T[];
  future: T[];
  /** When the last step was recorded, so quick typing counts as one step. */
  at: number;
}

export const emptyHistory = <T>(): History<T> => ({ past: [], future: [], at: 0 });
const QUICK = 800;

export function record<T>(h: History<T>, before: T, now: number): History<T> {
  if (h.past.length && !h.future.length && now - h.at < QUICK) return { ...h, at: now };
  return { past: [...h.past.slice(-49), before], future: [], at: now };
}

/** Goes one step back (or forward), returning what to show and the new history. */
export function step<T>(h: History<T>, current: T, back: boolean): { value: T; history: History<T> } | null {
  const from = back ? h.past : h.future;
  const value = from.at(-1);
  if (value === undefined) return null;
  const rest = from.slice(0, -1);
  const other = [...(back ? h.future : h.past), current];
  return { value, history: { past: back ? rest : other, future: back ? other : rest, at: 0 } };
}
