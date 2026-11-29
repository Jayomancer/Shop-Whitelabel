import shop from '@shop';
import { resolveFlags, type FeatureKey, type Flags } from '../core/features';
import { parseList } from '../core/format';
import { supabase } from './supabase';

export type Role = 'superadmin' | 'admin' | 'cashier';

export interface Workspace {
  role: Role;
  /** May change feature switches. */
  isSuperadmin: boolean;
  email: string;
  flags: Flags;
  categories: string[];
}

export interface Item {
  sku: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  condition: string | null;
  imageUrl: string | null;
}

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Returns null when the account is not on the staff list. */
export async function loadWorkspace(userId: string, email: string): Promise<Workspace | null> {
  const staff = check(await supabase.from('staff').select('role').eq('user_id', userId).maybeSingle());
  if (!staff) return null;
  const [superadmins, flags, settings] = await Promise.all([
    supabase.from('app_superadmins').select('email').limit(1),
    supabase.from('app_feature_flags').select('key,enabled'),
    supabase.from('settings').select('key,value').eq('key', 'invCategories'),
  ]);
  return {
    role: staff.role as Role,
    isSuperadmin: (check(superadmins) ?? []).length > 0,
    email,
    flags: resolveFlags(check(flags) ?? []),
    categories: parseList(check(settings)?.[0]?.value as string | undefined, shop.categories),
  };
}

export async function saveFlag(key: FeatureKey, enabled: boolean, email: string): Promise<void> {
  const rows = check(
    await supabase
      .from('app_feature_flags')
      .upsert({ key, enabled, updated_by: email, updated_at: new Date().toISOString() }, { onConflict: 'key' })
      .select('key'),
  );
  if (!rows?.length) throw new Error('Only the superadmin can change feature switches.');
}

/** Supabase returns at most 1000 rows per request, so read in pages. */
export async function listItems(): Promise<Item[]> {
  const items: Item[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(
      await supabase
        .from('inventory')
        .select('sku,name,category,price,stock,condition:item_condition,imageUrl:image_url')
        .order('sku')
        .range(from, from + 999),
    ) as unknown as Item[];
    items.push(...page);
    if (page.length < 1000) return items;
  }
}
