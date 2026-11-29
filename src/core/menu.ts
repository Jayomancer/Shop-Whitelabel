/** The order of the menu, saved for the whole shop. Entries starting with "§" are headings. */
export interface MenuLayout {
  order: string[];
  hidden: string[];
}

export const HEADING = '§';
export const isHeading = (entry: string) => entry.startsWith(HEADING);
/** These cannot be hidden, so nobody gets locked out. */
export const ALWAYS = ['/dashboard', '/settings'];
export const EMPTY_MENU: MenuLayout = { order: [], hidden: [] };

const strings = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 60))] : []);

export function readMenu(raw: unknown): MenuLayout {
  const saved = (raw ?? {}) as { order?: unknown; hidden?: unknown };
  return { order: strings(saved.order), hidden: strings(saved.hidden) };
}

/** The previous app saved button names under `nav_order`; this turns them into screens. */
const OLD: Record<string, string> = {
  Dashboard: '/dashboard', Pos: '/pos', Inventory: '/inventory', Sales: '/sales', Books: '/books', Referrals: '/referrals', Trade: '/trade-offers',
  Expenses: '/expenses', Customers: '/customers', Reports: '/reports', Consign: '/consignment', Money: '/money', Admin: '/settings',
};
export function fromOldMenu(raw: unknown): MenuLayout {
  const saved = (raw ?? {}) as { order?: unknown; hidden?: unknown; names?: Record<string, unknown> };
  const path = (id: string) => OLD[/^sideNav(\w+)Btn$/.exec(id)?.[1] ?? ''] ?? '';
  const order = strings(saved.order).map((id) => {
    if (id !== '|' && !id.startsWith(HEADING)) return path(id);
    const name = saved.names?.[id === '|' ? 'pe' : id];
    return HEADING + (typeof name === 'string' && name.trim() ? name.trim() : id === '|' ? 'Personal' : 'Section');
  });
  return { order: [...new Set(order.filter(Boolean))], hidden: strings(saved.hidden).map(path).filter(Boolean) };
}

/** Every available screen in the saved order. New screens go after the one they usually follow. */
export function fullOrder(available: string[], layout: MenuLayout): string[] {
  const order = layout.order.filter((e) => isHeading(e) || available.includes(e));
  available.forEach((path, i) => {
    if (order.includes(path)) return;
    let at = -1;
    for (let p = i - 1; p >= 0 && at < 0; p--) at = order.indexOf(available[p]!);
    // With nothing saved this keeps the usual order.
    order.splice(at >= 0 ? at + 1 : 0, 0, path);
  });
  return order;
}

/** What the menu shows: hidden screens and headings with nothing under them are left out. */
export function shownMenu(available: string[], layout: MenuLayout): string[] {
  const visible = fullOrder(available, layout).filter((e) => isHeading(e) || ALWAYS.includes(e) || !layout.hidden.includes(e));
  return visible.filter((e, i) => !isHeading(e) || (visible[i + 1] !== undefined && !isHeading(visible[i + 1]!)));
}

export function moveEntry(order: string[], index: number, by: -1 | 1): string[] {
  const to = index + by;
  if (order[index] === undefined || order[to] === undefined) return order;
  const next = [...order];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
