/**
 * Every feature of the app. Switches are stored in the app_feature_flags table; no row means "on".
 * `ready` is true once the screen exists in this TypeScript version.
 */
export const FEATURES = {
  inventory: { label: 'Inventory', step: 2, ready: false },
  pos: { label: 'Point of sale', step: 2, ready: false },
  sales: { label: 'Sales', step: 2, ready: false },
  barcodes: { label: 'Barcodes', step: 2, ready: false },
  smarthints: { label: 'Smart hints', step: 2, ready: false },
  storefront: { label: 'Online store', step: 3, ready: false },
  closedlogin: { label: 'Closed-store sign-in page', step: 3, ready: false },
  landing: { label: 'Landing page', step: 3, ready: false },
  ordermods: { label: 'Order changes and refunds', step: 3, ready: false },
  alerts: { label: 'Email alerts', step: 3, ready: false },
  wishlist: { label: 'Wishlist', step: 3, ready: false },
  publishtools: { label: 'Publishing tools', step: 3, ready: false },
  referrals: { label: 'Referrals', step: 4, ready: false },
  trade: { label: 'Trade offers', step: 4, ready: false },
  live: { label: 'Live selling', step: 4, ready: false },
  money: { label: 'Money tracker', step: 4, ready: false },
} satisfies Record<string, { label: string; step: 2 | 3 | 4; ready: boolean }>;

export type FeatureKey = keyof typeof FEATURES;
export type Flags = Record<FeatureKey, boolean>;
export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];

export function resolveFlags(rows: { key: string; enabled: boolean }[]): Flags {
  const flags = Object.fromEntries(FEATURE_KEYS.map((k) => [k, true])) as Flags;
  for (const row of rows) if (Object.hasOwn(FEATURES, row.key)) flags[row.key as FeatureKey] = row.enabled;
  return flags;
}
