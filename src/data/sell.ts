import type { SellRequest, SellSubmission, SellStatus } from '../core/sell';
import { supabase } from './supabase';

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

/** Sent by visitors. The database checks everything again and limits how many arrive. */
export async function submitSellRequest(request: SellSubmission): Promise<void> {
  const { error } = await supabase.rpc('submit_sell_request', { p: request });
  if (!error) return;
  // Messages raised by the database are written for the visitor; anything else is not.
  throw new Error(error.code === 'P0001' ? error.message : 'We could not send your request. Please try again or message us.');
}

export async function countNewSellRequests(): Promise<number> {
  const { count, error } = await supabase.from('sell_requests').select('id', { count: 'exact', head: true }).eq('status', 'new');
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/** Without the photos, which are fetched when a request is opened. */
export async function listSellRequests(): Promise<SellRequest[]> {
  return check(
    await supabase.from('sell_requests')
      .select('id,createdAt:created_at,name,phone,facebook,item:item_name,category,condition,details,asking,status,note:admin_note,movedSku:moved_sku,removedSku:removed_sku,agreedAt:agreed_at,agreedTerms:agreed_terms')
      .order('created_at', { ascending: false }).limit(500),
  ) as unknown as SellRequest[];
}

export async function sellPhotos(id: string): Promise<string[]> {
  const row = check(await supabase.from('sell_requests').select('photos').eq('id', id).maybeSingle());
  // Only pictures stored the way the form sends them are shown.
  return ((row?.photos ?? []) as string[]).filter((p) => p.startsWith('data:image/jpeg;base64,'));
}

export async function updateSellRequest(id: string, change: Partial<{ status: SellStatus; admin_note: string; moved_sku: string; removed_sku: string }>): Promise<void> {
  const rows = check(await supabase.from('sell_requests').update(change).eq('id', id).select('id'));
  if (!rows?.length) throw new Error('That request no longer exists. Reload and try again.');
}

export async function deleteSellRequest(id: string): Promise<void> {
  check(await supabase.from('sell_requests').delete().eq('id', id));
}
