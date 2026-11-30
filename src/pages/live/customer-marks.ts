import { useRef } from 'react';

export interface Mark {
  number: number;
  /** The class that sets the color. */
  tone: string;
}

/** How many different colors there are; the number on each box tells customers apart beyond that. */
const COLORS = 8;

/**
 * Gives each customer in the batch a number that stays theirs while others come and go.
 * A name still being typed is shown the number it would get.
 */
export function useCustomerMarks(names: string[]) {
  const kept = useRef(new Map<string, number>());
  const next = new Map([...kept.current].filter(([name]) => names.includes(name)));
  const free = () => {
    const used = new Set(next.values());
    let n = 1;
    while (used.has(n)) n++;
    return n;
  };
  for (const name of names) if (!next.has(name)) next.set(name, free());
  kept.current = next;
  return (name: string): Mark => {
    const number = next.get(name) ?? free();
    return { number, tone: `who-${((number - 1) % COLORS) + 1}` };
  };
}
