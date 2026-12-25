import shop from '@shop';
import { resolveFlags, type FeatureKey, type Flags } from '../core/features';
import { swapPhoto } from '../core/photo-shrink';
import { parseList } from '../core/format';
import { photoList, type Item } from '../core/items';
import { categoryList, packCategories } from '../core/store';
import type { SaleRow, SaleStatus, toPayload } from '../core/sales';
import { shrinkPhoto } from '../ui/shrink-image';
import { supabase } from './supabase';

export type Role = 'superadmin' | 'admin' | 'cashier';

export interface Workspace {
  role: Role;
  /** May change feature switches. */
  isSuperadmin: boolean;
  email: string;
  flags: Flags;
  categories: string[];
  /** The category chosen first for new items. */
  usualCategory: string;
  /** Optional item code prefixes the shop uses. */
  skuTypes: string[];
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
    supabase.from('settings').select('key,value').in('key', ['invCategories', 'defaultInvCategory', 'skuTypes']),
  ]);
  const saved = Object.fromEntries((check(settings) ?? []).map((r) => [r.key as string, r.value as string]));
  const categories = parseList(saved.invCategories, shop.categories);
  return {
    role: staff.role as Role,
    isSuperadmin: (check(superadmins) ?? []).length > 0,
    email,
    flags: resolveFlags(check(flags) ?? []),
    categories,
    usualCategory: categories.includes(saved.defaultInvCategory ?? '') ? saved.defaultInvCategory! : (categories[0] ?? ''),
    skuTypes: parseList(saved.skuTypes, []),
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
async function readAll<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(await supabase.from(table).select(columns).order(orderBy).range(from, from + 999)) as unknown as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

// ───────────── Items ─────────────
type ItemRow = Omit<Item, 'photos' | 'extraCategories'> & { imageUrl: string | null; imageUrls: unknown; extra: string | null };

/** Prices before a drop. Empty while the database does not have them yet. */
async function loadOldPrices(): Promise<Map<string, number>> {
  const { data } = await supabase.from('inventory').select('sku,old:old_price').not('old_price', 'is', null);
  return new Map((data ?? []).map((r) => [String(r.sku), Number(r.old)]));
}

/** Keeps the price each item had, to show it crossed out. The new prices are already saved, so a problem here is not reported. */
export async function setOldPrices(items: Item[]): Promise<void> {
  for (const i of items) await supabase.from('inventory').update({ old_price: i.price }).eq('sku', i.sku);
}

export async function clearOldPrice(sku: string): Promise<void> {
  check(await supabase.from('inventory').update({ old_price: null }).eq('sku', sku).select('sku'));
}

export async function listItems(): Promise<Item[]> {
  const [old, rows] = await Promise.all([loadOldPrices(), readAll<ItemRow>(
    'inventory',
    'sku,name,category,costPrice:cost_price,price,stock,isConsigned:is_consigned,supplierName:supplier_name,consignPercent:consign_percent,description,condition:item_condition,imageUrl:image_url,imageUrls:image_urls,extra:extra_categories,createdAt:created_at',
    'sku',
  )]);
  return rows.map(({ imageUrl, imageUrls, extra, ...item }) => ({
    ...item,
    oldPrice: old.get(item.sku) ?? null,
    extraCategories: categoryList('', extra),
    description: item.description ?? '',
    condition: item.condition ?? '',
    photos: photoList(imageUrl, imageUrls),
  }));
}

function toRow(item: Item) {
  return {
    sku: item.sku.trim(),
    name: item.name.trim(),
    category: item.category,
    cost_price: item.costPrice,
    price: item.price,
    stock: item.stock,
    is_consigned: item.isConsigned,
    supplier_name: item.supplierName.trim(),
    consign_percent: item.isConsigned ? item.consignPercent : null,
    description: item.description,
    item_condition: item.condition.trim() || null,
    image_url: item.photos[0] ?? null,
    image_urls: item.photos,
    // Saved as "|Name|Other|". The main category is never repeated.
    ...(item.extraCategories && { extra_categories: packCategories(item.category, item.extraCategories) }),
  };
}

export async function createItem(item: Item): Promise<void> {
  const { error } = await supabase.from('inventory').insert(toRow(item));
  if (error?.code === '23505') throw new Error(`Item code ${item.sku} already exists.`);
  if (error) throw new Error(error.message);
}

/** Stock is written only when the user changed it, and only if no sale changed it in the meantime. */
export async function updateItem(item: Item, previousStock: number): Promise<void> {
  const { sku: _sku, stock, ...row } = toRow(item);
  const stockChanged = stock !== previousStock;
  // item.sku is the saved code, used exactly as stored.
  let query = supabase.from('inventory').update(stockChanged ? { ...row, stock } : row).eq('sku', item.sku);
  if (stockChanged) query = query.eq('stock', previousStock);
  const rows = check(await query.select('sku'));
  if (!rows?.length) {
    throw new Error(stockChanged ? 'Stock changed while you were editing. Close this form and open the item again.' : 'The item was not saved.');
  }
}

export async function deleteItem(sku: string): Promise<void> {
  const rows = check(await supabase.from('inventory').delete().eq('sku', sku).select('sku'));
  if (!rows?.length) throw new Error('The item was not deleted.');
}

/** Saves cells changed in the table. Stock is refused if a sale changed it in the meantime. */
export async function saveItemChange(item: Item, change: Partial<Item>): Promise<void> {
  const row: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(COLUMN_OF)) {
    const value = change[key as keyof typeof COLUMN_OF];
    if (value !== undefined) row[column] = typeof value === 'string' ? value.trim() : value;
  }
  let query = supabase.from('inventory').update(row).eq('sku', item.sku);
  if (change.stock !== undefined) query = query.eq('stock', item.stock);
  const rows = check(await query.select('sku'));
  if (!rows?.length) throw new Error(change.stock !== undefined ? 'stock changed while you were editing. Reload and try again' : 'it was not saved');
}

/** Adds many items, in groups the database saves whole. */
export async function createItems(items: Item[]): Promise<number> {
  for (let from = 0; from < items.length; from += 200) {
    const { error } = await supabase.from('inventory').insert(items.slice(from, from + 200).map(toRow));
    if (error) {
      const why = error.code === '23505' ? 'an item code was added by someone else' : error.message;
      throw new Error(`${from} items were added, then it stopped: ${why}.`);
    }
  }
  return items.length;
}

const COLUMN_OF = { name: 'name', category: 'category', costPrice: 'cost_price', price: 'price', stock: 'stock', isConsigned: 'is_consigned', supplierName: 'supplier_name', consignPercent: 'consign_percent' } as const;

/** Changes only the given details, on one or many items. */
export async function patchItems(skus: string[], values: Partial<Item>): Promise<void> {
  const row: Record<string, unknown> = {};
  for (const [key, column] of Object.entries(COLUMN_OF)) {
    const value = values[key as keyof typeof COLUMN_OF];
    if (value !== undefined) row[column] = value;
  }
  if (values.isConsigned === false) row.consign_percent = null;
  if (!Object.keys(row).length) return;
  for (let from = 0; from < skus.length; from += 100) {
    const part = skus.slice(from, from + 100);
    const saved = check(await supabase.from('inventory').update(row).in('sku', part).select('sku'));
    if (saved?.length !== part.length) throw new Error('Some items were not changed. Reload and try again.');
  }
}

export async function deleteItems(skus: string[]): Promise<void> {
  for (let from = 0; from < skus.length; from += 100) {
    const part = skus.slice(from, from + 100);
    const gone = check(await supabase.from('inventory').delete().in('sku', part).select('sku'));
    if (gone?.length !== part.length) throw new Error('Some items were not deleted. Reload and try again.');
  }
}

const PHOTO_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export async function uploadPhoto(file: File, sku: string): Promise<string> {
  if (!PHOTO_TYPES[file.type]) throw new Error('Use a JPG, PNG, WebP or GIF picture.');
  if (file.size > 15 * 1024 * 1024) throw new Error('Each picture must be 15 MB or smaller.');
  const small = await shrinkPhoto(file);
  const extension = PHOTO_TYPES[small.type]!;
  if (small.size > 5 * 1024 * 1024) throw new Error('This picture is still over 5 MB. Please use a smaller one.');
  const safe = sku.replace(/[^A-Za-z0-9_-]/g, '_');
  const path = `${safe}-${crypto.randomUUID()}.${extension}`;
  const bucket = supabase.storage.from('inventory-images');
  check(await bucket.upload(path, small, { cacheControl: '31536000', contentType: small.type }));
  return bucket.getPublicUrl(path).data.publicUrl;
}

/** Where this shop's own pictures are served from. */
export const photoStorageStart = () => supabase.storage.from('inventory-images').getPublicUrl('x').data.publicUrl.slice(0, -1);

/** Points an item at a new copy of one picture, reading the newest list first. */
export async function replacePhoto(sku: string, from: string, to: string): Promise<void> {
  const item = (await listItems()).find((i) => i.sku === sku);
  if (!item?.photos.includes(from)) throw new Error('The item changed. Reload and try again.');
  const photos = swapPhoto(item.photos, from, to);
  const rows = check(await supabase.from('inventory').update({ image_url: photos[0], image_urls: photos }).eq('sku', sku).select('sku'));
  if (!rows?.length) throw new Error('The picture was not saved.');
}

// ───────────── Sales ─────────────
export const listSales = () =>
  readAll<SaleRow>(
    'sales',
    'id,invoiceNo:invoice_no,date,customerName:customer_name,sku,itemName:item_name,quantity,totalCost:total_cost,totalPrice:total_price,status,discountType:discount_type,discountVal:discount_val,comments,isConsigned:is_consigned,consignorPercent:consignor_percent,consignSplitType:consign_split_type,consignSplitAmount:consign_split_amount,consignRemitted:consign_remitted,txMode:tx_mode,liveCode:live_code,secondMiner:second_miner',
    'id',
  );

export async function listCustomerNames(): Promise<string[]> {
  return (await readAll<{ name: string }>('customers', 'name', 'name')).map((c) => c.name);
}

type Payload = ReturnType<typeof toPayload>[];

/** Returns the new invoice number. The database saves every line or none. */
export async function recordSale(sale: { customer: string; status: SaleStatus; comments: string; date: string; lines: Payload }): Promise<string> {
  const result = check(
    await supabase.rpc('record_sale', {
      p_customer_name: sale.customer.trim(),
      p_items: sale.lines,
      p_status: sale.status,
      p_comments: sale.comments.trim(),
      p_date: sale.date,
    }),
  ) as { invoiceNo: string };
  // The sale is already saved; a problem adding the customer must not report it as failed.
  await supabase.from('customers').upsert({ name: sale.customer.trim() }, { onConflict: 'name', ignoreDuplicates: true });
  return result.invoiceNo;
}

export async function editSale(invoiceNo: string, sale: { customer: string; comments: string; date: string; lines: Payload }): Promise<void> {
  check(
    await supabase.rpc('edit_sale', {
      p_invoice_no: invoiceNo,
      p_customer_name: sale.customer.trim(),
      p_comments: sale.comments.trim(),
      p_date: sale.date,
      p_items: sale.lines,
    }),
  );
}

export async function setSaleStatus(invoiceNo: string, status: SaleStatus): Promise<void> {
  check(await supabase.rpc('set_sale_status', { p_invoice_no: invoiceNo, p_status: status }));
}

export async function deleteSale(invoiceNo: string): Promise<void> {
  check(await supabase.rpc('delete_sale', { p_invoice_no: invoiceNo }));
}
