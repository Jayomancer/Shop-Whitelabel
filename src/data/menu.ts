import { fromOldMenu, readMenu, type MenuLayout } from '../core/menu';
import { supabase } from './supabase';

const parse = (value: unknown): unknown => {
  try {
    return JSON.parse(String(value));
  } catch {
    return null;
  }
};

/** Uses the previous app's arrangement until one is saved here. */
export async function loadMenu(): Promise<MenuLayout> {
  const { data, error } = await supabase.from('settings').select('key,value').in('key', ['shop_menu', 'nav_order']);
  if (error) throw new Error(error.message);
  const saved = Object.fromEntries((data ?? []).map((r) => [r.key as string, r.value as string]));
  return saved.shop_menu ? readMenu(parse(saved.shop_menu)) : fromOldMenu(parse(saved.nav_order));
}

export async function saveMenu(layout: MenuLayout): Promise<void> {
  const { error } = await supabase.from('settings').upsert({ key: 'shop_menu', value: JSON.stringify(layout) });
  if (error) throw new Error(error.message);
}
