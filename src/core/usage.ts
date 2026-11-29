/** How much of the database plan is used. Limits are the usual ones for each plan. */
export const MB = 1024 * 1024;

export const PLANS = {
  free: { label: 'Free', database: 500 * MB, storage: 1024 * MB },
  pro: { label: 'Pro', database: 8192 * MB, storage: 102400 * MB },
} as const;
export type Plan = keyof typeof PLANS;

export interface Usage {
  databaseBytes: number;
  storageBytes: number;
  files: number;
  averageBytes: number;
  bigFiles: number;
  possibleSavings: number;
  largest: { name: string; bytes: number }[];
  items: number;
}

const number = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function readUsage(raw: unknown): Usage {
  const d = ((typeof raw === 'string' ? JSON.parse(raw) : raw) ?? {}) as Record<string, unknown>;
  return {
    databaseBytes: number(d.db_bytes),
    storageBytes: number(d.storage_bytes),
    files: number(d.storage_files),
    averageBytes: number(d.avg_bytes),
    bigFiles: number(d.big_files),
    possibleSavings: number(d.big_savings),
    largest: Array.isArray(d.top_files) ? d.top_files.map((f: { name?: unknown; bytes?: unknown }) => ({ name: String(f.name ?? ''), bytes: number(f.bytes) })) : [],
    items: number(d.inventory_rows),
  };
}

export function size(bytes: number): string {
  if (bytes >= 1024 * MB) return `${(bytes / 1024 / MB).toFixed(2)} GB`;
  if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export function level(used: number, limit: number) {
  const percent = limit ? (used * 100) / limit : 0;
  return { percent, label: percent >= 85 ? 'Near the limit' : percent >= 60 ? 'Getting full' : 'Healthy' };
}

/** What adding more pictures would take, using 300 KB when there is nothing to average. */
export function plan(usage: Usage, limit: number, products: number, each: number) {
  const photo = usage.averageBytes || 300 * 1024;
  const added = Math.max(0, products || 0) * Math.max(0, each || 0) * photo;
  return { added, after: usage.storageBytes + added, roomFor: Math.max(0, Math.floor((limit - usage.storageBytes) / photo)) };
}
