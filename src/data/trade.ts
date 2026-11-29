import type { Trade } from '../core/trade';
import { supabase } from './supabase';

const BUCKET = 'trade-offers';
function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

export async function countNewTrades(): Promise<number> {
  const { count, error } = await supabase.from('trade_offers').select('id', { count: 'exact', head: true }).eq('status', 'new');
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function listTrades(): Promise<Trade[]> {
  return check(
    await supabase.from('trade_offers')
      .select('id,createdAt:created_at,sku,itemName:item_name,itemPrice:item_price,name,phone,facebook,offer,offerValue:offer_value,images,status,note:admin_note,topup')
      .order('created_at', { ascending: false }).limit(500),
  ) as unknown as Trade[];
}

/** Photos are private, so each viewing uses a link that expires after an hour. */
export async function photoLinks(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const links = check(await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600));
  return (links ?? []).flatMap((l) => (l.signedUrl ? [l.signedUrl] : []));
}

export async function updateTrade(id: string, change: Partial<{ status: string; admin_note: string; topup: number | null; contacted_at: string; decided_at: string }>): Promise<void> {
  const rows = check(await supabase.from('trade_offers').update(change).eq('id', id).select('id'));
  if (!rows?.length) throw new Error('That offer no longer exists. Reload and try again.');
}

export async function deleteTrade(trade: Trade): Promise<void> {
  if (trade.images?.length) check(await supabase.storage.from(BUCKET).remove(trade.images));
  check(await supabase.from('trade_offers').delete().eq('id', trade.id));
}
