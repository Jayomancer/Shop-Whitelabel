import type { CartLine, Item, Role, SaleRow, SaleStatus } from '../domain/types';
import { DEFAULT_BRAND, type Brand } from './brand';
import { resolveFlags, type FeatureKey, type Flags } from './features';
import { db } from './supabase';

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

/** Supabase returns at most 1000 rows per request, so read in pages. */
async function fetchAll<T>(table: string, columns: string, orderBy: string): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(await db().from(table).select(columns).order(orderBy).range(from, from + 999)) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

export async function loadRole(userId: string): Promise<Role | null> {
  const row = check(await db().from('staff').select('role').eq('user_id', userId).maybeSingle());
  return (row?.role as Role | undefined) ?? null;
}

export async function loadFlags(): Promise<Flags> {
  return resolveFlags(check(await db().from('feature_flags').select('key,enabled')) ?? []);
}

export async function saveFlag(key: FeatureKey, enabled: boolean): Promise<void> {
  const rows = check(await db().from('feature_flags').upsert({ key, enabled }).select('key'));
  if (!rows?.length) throw new Error('Only the superadmin can change feature switches.');
}

export async function loadBrand(): Promise<Brand> {
  const row = check(await db().from('shop_config').select('brand').eq('id', 1).maybeSingle());
  return { ...DEFAULT_BRAND, ...((row?.brand as Partial<Brand> | undefined) ?? {}) };
}

export async function saveBrand(brand: Brand): Promise<void> {
  const rows = check(await db().from('shop_config').upsert({ id: 1, brand }).select('id'));
  if (!rows?.length) throw new Error('You are not allowed to change the shop settings.');
}

const ITEM_COLUMNS =
  'sku,name,category,costPrice:cost_price,price,stock,isConsigned:is_consigned,supplierName:supplier_name,consignPercent:consign_percent,description,imageUrl:image_url';

export const listItems = () => fetchAll<Item>('inventory', ITEM_COLUMNS, 'sku');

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
    image_url: item.imageUrl.trim(),
  };
}

export async function createItem(item: Item): Promise<void> {
  const { error } = await db().from('inventory').insert(toRow(item));
  if (error?.code === '23505') throw new Error(`SKU ${item.sku} already exists.`);
  if (error) throw new Error(error.message);
}

/** Stock is written only when the user changed it, and only if no sale changed it in the meantime. */
export async function updateItem(item: Item, previousStock: number): Promise<void> {
  const { sku, stock, ...row } = toRow(item);
  const stockChanged = stock !== previousStock;
  let query = db().from('inventory').update(stockChanged ? { ...row, stock } : row).eq('sku', sku);
  if (stockChanged) query = query.eq('stock', previousStock);
  const rows = check(await query.select('sku'));
  if (!rows?.length) {
    throw new Error(stockChanged ? 'Stock changed while you were editing. Close this form, reload and try again.' : 'Item was not saved.');
  }
}

export async function deleteItem(sku: string): Promise<void> {
  const rows = check(await db().from('inventory').delete().eq('sku', sku).select('sku'));
  if (!rows?.length) throw new Error('Item was not deleted. Only an admin can delete items.');
}

export async function recordSale(input: {
  customerName: string;
  status: Exclude<SaleStatus, 'Voided'>;
  comments: string;
  lines: CartLine[];
}): Promise<string> {
  return check(
    await db().rpc('record_sale', {
      p_customer_name: input.customerName.trim(),
      p_status: input.status,
      p_comments: input.comments.trim(),
      p_items: input.lines.map((l) => ({
        sku: l.sku,
        quantity: l.quantity,
        unit_price: l.unitPrice,
        discount_type: l.discountType,
        discount_value: l.discountValue,
      })),
    }),
  ) as string;
}

export const listSales = () =>
  fetchAll<SaleRow>(
    'sales',
    'id,invoiceNo:invoice_no,date,customerName:customer_name,sku,itemName:item_name,quantity,totalPrice:total_price,status,comments',
    'id',
  );

export async function setSaleStatus(invoiceNo: string, status: SaleStatus): Promise<void> {
  check(await db().rpc('set_sale_status', { p_invoice_no: invoiceNo, p_status: status }));
}
