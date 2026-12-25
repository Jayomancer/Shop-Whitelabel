/**
 * Every feature of the app. Switches are stored in the app_feature_flags table; no row means "on",
 * except for features marked `off` (new trial screens), which start switched off.
 * `ready` is true once the screen exists in this TypeScript version.
 */
export const FEATURES = {
  dashboard: { label: 'Home dashboard', step: 4, ready: true },
  orderalerts: { label: 'New-order alerts', step: 3, ready: true },
  inventory: { label: 'Inventory', step: 2, ready: true },
  pos: { label: 'Point of sale', step: 2, ready: true },
  sales: { label: 'Sales', step: 2, ready: true },
  barcodes: { label: 'Barcodes', step: 2, ready: true },
  customers: { label: 'Customers', step: 4, ready: true },
  expenses: { label: 'Expenses', step: 4, ready: true },
  reports: { label: 'Reports', step: 4, ready: true },
  consignment: { label: 'Consignment', step: 4, ready: true },
  bulkremit: { label: "Mark all of a consignor's sales as remitted at once", step: 4, ready: true },
  captions: { label: 'Facebook captions for items', step: 4, ready: true },
  smarthints: { label: 'Smart hints', step: 4, ready: true },
  storefront: { label: 'Online store', step: 3, ready: true },
  closedlogin: { label: 'Closed-store sign-in page', step: 3, ready: true },
  landing: { label: 'Landing page', step: 3, ready: true },
  ordermods: { label: 'Order changes and refunds', step: 3, ready: true },
  alerts: { label: 'Email alerts', step: 3, ready: true },
  messenger: { label: 'Messenger button in the online store', step: 3, ready: true },
  wishlist: { label: 'Wishlist', step: 3, ready: true },
  publishtools: { label: 'Publishing tools', step: 3, ready: true },
  referrals: { label: 'Referrals', step: 4, ready: true },
  trade: { label: 'Trade offers', step: 4, ready: true },
  live: { label: 'Live selling', step: 4, ready: true },
  liveprice: { label: 'One selling price per customer in live selling', step: 4, ready: true },
  sellrequests: { label: 'Sell-for-me requests from the online store (beta)', step: 4, ready: true },
  money: { label: 'Money tracker', step: 4, ready: true },
  itempicker: { label: 'Item list pop-up in point of sale', step: 4, ready: true },
  poscost: { label: 'Cost and profit in point of sale (not shown to cashiers)', step: 4, ready: true },
  menuicons: { label: 'Menu icons', step: 4, ready: true },
  postable: { label: 'Table view in point of sale', step: 4, ready: true },
  supplierlist: { label: 'Supplier and consignor drop-down', step: 4, ready: true },
  photoframe: { label: 'Reposition item photos', step: 4, ready: true },
  darkmode: { label: 'Dark mode', step: 4, ready: true },
  menuorder: { label: 'Arrange menu', step: 4, ready: true },
  bottombar: { label: 'Bottom menu bar on phones', step: 4, ready: true },
  shrinkphotos: { label: 'Shrink large photos', step: 4, ready: true },
  exports: { label: 'Download sales and customers', step: 4, ready: true },
  consignors: { label: 'Consignor list', step: 4, ready: true },
  usagemeter: { label: 'Space used', step: 4, ready: true },
  payoutreminders: { label: 'Consignor payout reminders', step: 4, ready: true },
  postpicks: { label: 'What to post today', step: 4, ready: true },
  backupreminder: { label: 'Weekly backup reminder', step: 4, ready: true },
  slowitems: { label: 'Slow-item price drops', step: 4, ready: true, off: true },
  releaseorders: { label: 'Release unpaid online orders', step: 4, ready: true, off: true },
  books: { label: 'Books & Sales (beta, Philippines)', step: 4, ready: true, off: true },
  tax: { label: 'Tax setup, BIR (beta, Philippines)', step: 4, ready: true, off: true },
  storeextras: { label: 'Store price filter, photo zoom, suggestions and saved details', step: 4, ready: true },
  invoicefiles: { label: 'Invoice image and PDF download', step: 4, ready: true },
} satisfies Record<string, { label: string; step: 2 | 3 | 4; ready: boolean; off?: boolean }>;

export type FeatureKey = keyof typeof FEATURES;
export type Flags = Record<FeatureKey, boolean>;
export const FEATURE_KEYS = Object.keys(FEATURES) as FeatureKey[];

export function resolveFlags(rows: { key: string; enabled: boolean }[]): Flags {
  const flags = Object.fromEntries(FEATURE_KEYS.map((k) => [k, !(FEATURES[k] as { off?: boolean }).off])) as Flags;
  for (const row of rows) if (Object.hasOwn(FEATURES, row.key)) flags[row.key as FeatureKey] = row.enabled;
  return flags;
}
