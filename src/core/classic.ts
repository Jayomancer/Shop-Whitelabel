/** Screens of the new app and the matching address in the classic (original HTML) app. */
const CLASSIC_PATHS: Record<string, string> = {
  '/dashboard': '/dashboard',
  '/pos': '/pos',
  '/inventory': '/inventory',
  '/sales': '/sales',
  '/books': '/books',
  '/live': '/live',
  '/trade-offers': '/trade-offers',
  '/referrals': '/referrals',
  '/consignment': '/consignment',
  '/customers': '/customers',
  '/expenses': '/expenses',
  '/reports': '/reports',
  '/money': '/money',
  '/design': '/store-builder',
  '/settings': '/settings',
};

/** The classic app's address for a screen, or null when the shop has none or the classic app lacks that screen. */
export function classicAddress(classicUrl: string | undefined, path: string): string | null {
  const target = CLASSIC_PATHS[path];
  if (!classicUrl || !target) return null;
  try {
    const url = new URL(classicUrl);
    if (url.protocol !== 'https:' && url.hostname !== 'localhost') return null;
    return url.origin + target;
  } catch {
    return null;
  }
}
