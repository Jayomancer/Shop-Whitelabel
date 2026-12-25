/** Data for visitors. It only uses what the database lets anyone see, plus the shop's server functions. */
import { resolveFlags, type Flags } from '../core/features';
import { categoryList, plainText, type CartRow, type Checkout, type Product } from '../core/store';
import { photoList } from '../core/items';
import type { TradeSubmission } from '../core/trade';
import { supabase } from './supabase';

export async function loadPublicFlags(): Promise<Flags> {
  const { data, error } = await supabase.from('app_feature_flags').select('key,enabled');
  if (error) throw new Error(error.message);
  return resolveFlags(data);
}

const COLUMNS = 'sku,name,category,price,stock,image_url,image_urls,description,created_at,item_condition,extra_categories';
interface ProductRow {
  sku: string;
  name: string;
  category: string | null;
  price: number;
  stock: number;
  image_url: string | null;
  image_urls: unknown;
  description: string | null;
  created_at: string | null;
  item_condition: string | null;
  extra_categories: string | null;
  old_price?: number | null;
}

export async function listProducts(): Promise<Product[]> {
  const products: Product[] = [];
  let oldPrices = true;
  for (let from = 0; ; from += 1000) {
    const read = (columns: string) => supabase.from('public_store_products').select(columns).order('sku').range(from, from + 999).overrideTypes<ProductRow[], { merge: false }>();
    let { data, error } = await read(oldPrices ? `${COLUMNS},old_price` : COLUMNS);
    // A database without update 0009 has no old prices; the store works without them.
    if (error && oldPrices) {
      oldPrices = false;
      ({ data, error } = await read(COLUMNS));
    }
    if (error || !data) throw new Error(error?.message ?? 'No answer');
    for (const row of data) {
      products.push({
        sku: row.sku,
        name: row.name,
        category: row.category ?? '',
        categories: categoryList(row.category ?? '', row.extra_categories),
        price: Number(row.price),
        stock: Number(row.stock),
        photos: photoList(row.image_url, row.image_urls),
        description: plainText(row.description ?? ''),
        condition: row.item_condition ?? '',
        createdAt: row.created_at ?? '',
        oldPrice: row.old_price ? Number(row.old_price) : null,
      });
    }
    if (data.length < 1000) return products;
  }
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !data) throw new Error(data?.error ?? 'We could not do that right now. Please try again.');
  return data;
}

export const submitOrder = (details: Checkout, items: CartRow[], key: string, honeypot: string, referral: string) =>
  post<{ order_no: string; total: number }>('/api/submit-order', { ...details, items, honeypot, idempotency_key: key, referral_code: referral });

export const notifyMe = (sku: string, contact: string, honeypot: string) => post<{ ok: true; inStock?: boolean }>('/api/notify-me', { sku, contact, honeypot });

export const submitTrade = (offer: TradeSubmission) => post<{ ok: true }>('/api/submit-trade', offer);

/** The referrer behind a code, or null when the code is unknown or switched off. */
export async function referralLink(code: string): Promise<{ name: string; skus: string[] } | null> {
  const { data, error } = await supabase.rpc('get_referral_link', { p_code: code });
  if (error) throw new Error(error.message);
  return data as { name: string; skus: string[] } | null;
}

export interface Tracked {
  found: boolean;
  order_no: string;
  created_at: string;
  status: string;
  total: number;
  fulfillment_status: string | null;
  sales_status: string | null;
  /** Left out until database update 0009 has been run. */
  paid?: boolean;
  pay_by?: string | null;
}

export async function trackOrder(orderNo: string, phone: string): Promise<Tracked> {
  const { data, error } = await supabase.rpc('track_public_order', { p_order_no: orderNo.trim(), p_phone: phone.trim() });
  if (error) throw new Error('We could not check your order right now. Please try again.');
  if (!(data as Tracked | null)?.found) throw new Error('We could not find an order matching those details.');
  return data as Tracked;
}

export interface Changeable {
  can_change: boolean;
  address: string | null;
  notes: string | null;
  items: { id: string; name: string; quantity: number; unit_price: number; stock: number }[];
}

export const lookupOrder = (order_no: string, phone: string) => post<Changeable>('/api/order-change', { action: 'lookup', order_no, phone });
export const cancelOwnOrder = (order_no: string, phone: string) => post<{ ok: true }>('/api/order-change', { action: 'cancel', order_no, phone });
export const editOwnOrder = (order_no: string, phone: string, items: { id: string; quantity: number }[], address: string, notes: string) =>
  post<{ ok: true; total: number }>('/api/order-change', { action: 'edit', order_no, phone, items, address, notes });
