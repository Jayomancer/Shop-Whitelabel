/** The list of consignors: names on consigned items, plus those with a saved split. */
export interface Consignor {
  name: string;
  items: number;
  percent: number | null;
}

export const cleanName = (name: string) => name.replace(/[<>]/g, '').trim().slice(0, 80);

export function consignorList(items: { supplierName: string; consigned: boolean }[], defaults: Record<string, number>): Consignor[] {
  const names = new Set([...items.filter((i) => i.consigned).map((i) => i.supplierName.trim()), ...Object.keys(defaults)].filter(Boolean));
  return [...names]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ name, items: items.filter((i) => i.supplierName.trim() === name).length, percent: defaults[name] ?? null }));
}

export const percentProblem = (percent: number) => (Number.isFinite(percent) && percent >= 0 && percent <= 100 ? '' : 'The split must be between 0 and 100.');

/** Moves a saved split to the new name. A name that already has one keeps it. */
export function renameDefault(defaults: Record<string, number>, from: string, to: string): Record<string, number> {
  const next = { ...defaults };
  if (from in next && !(to in next)) next[to] = next[from]!;
  delete next[from];
  return next;
}
