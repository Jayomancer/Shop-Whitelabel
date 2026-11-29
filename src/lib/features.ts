/**
 * Every feature must be listed here and in supabase/schema.sql (feature_flags).
 * A missing database row falls back to the default below.
 */
export const FEATURES = {
  dashboard: { label: 'Dashboard', help: 'Home page with totals, shortcuts and low stock.', default: true },
  inventory: { label: 'Inventory', help: 'Product list, adding and editing items.', default: true },
  pos: { label: 'Point of sale', help: 'Selling items. The database refuses new sales when off.', default: true },
  sales: { label: 'Sales history', help: 'Invoice list, mark as paid and void.', default: true },
  discounts: { label: 'Discounts', help: 'Per-item discounts at the point of sale.', default: true },
  reservations: { label: 'Reservations', help: 'Save a sale as Reserved (unpaid).', default: true },
  consignment: { label: 'Consignment', help: 'Consignor name and share % on items.', default: false },
} as const;

export type FeatureKey = keyof typeof FEATURES;
export type Flags = Record<FeatureKey, boolean>;

export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];

export function resolveFlags(rows: { key: string; enabled: boolean }[]): Flags {
  const flags = Object.fromEntries(FEATURE_KEYS.map((k) => [k, FEATURES[k].default])) as Flags;
  for (const row of rows) {
    if (Object.hasOwn(FEATURES, row.key)) flags[row.key as FeatureKey] = row.enabled;
  }
  return flags;
}
