import { FEATURE_KEYS, type FeatureKey } from './features';

/** How the feature switches are grouped on the Settings screen. Every feature belongs to exactly one group. */
export const FEATURE_GROUPS: { name: string; note: string; keys: FeatureKey[] }[] = [
  {
    name: 'Selling in the shop',
    note: 'Point of sale, live selling, barcodes and sales.',
    keys: ['pos', 'postable', 'itempicker', 'poscost', 'barcodes', 'live', 'liveprice', 'sales', 'orderalerts', 'invoicefiles', 'exports'],
  },
  {
    name: 'Stock and photos',
    note: 'Inventory and how item photos behave.',
    keys: ['inventory', 'photoframe', 'shrinkphotos', 'supplierlist', 'captions', 'smarthints'],
  },
  {
    name: 'Online store',
    note: 'What customers see and can do online.',
    keys: ['storefront', 'landing', 'closedlogin', 'storeextras', 'messenger', 'wishlist', 'ordermods', 'trade', 'sellrequests', 'referrals', 'alerts', 'publishtools'],
  },
  {
    name: 'People and consignment',
    note: 'Customers, consignors and their payouts.',
    keys: ['customers', 'consignment', 'consignors', 'bulkremit'],
  },
  {
    name: 'Money and reports',
    note: 'Expenses, reports and tax tools.',
    keys: ['dashboard', 'expenses', 'reports', 'money', 'books', 'tax', 'usagemeter'],
  },
  {
    name: 'Automations',
    note: 'Work the app does by itself. Set the days under the Automations tab.',
    keys: ['payoutreminders', 'postpicks', 'backupreminder', 'slowitems', 'releaseorders'],
  },
  {
    name: 'Menu and look',
    note: 'How the app looks on your screen.',
    keys: ['menuicons', 'menuorder', 'bottombar', 'darkmode'],
  },
];

/** Features missing from every group, so none can be left out by mistake. */
export function ungroupedFeatures(): FeatureKey[] {
  const grouped = new Set(FEATURE_GROUPS.flatMap((g) => g.keys));
  return FEATURE_KEYS.filter((k) => !grouped.has(k));
}
