import type { Conversion, OrderState, Payout, ReferralItem, ReferralLink } from '../core/referrals';
import { supabase } from './supabase';

type Result<T> = { data: T; error: { message: string; code?: string } | null };
function check<T>({ data, error }: Result<T>): T {
  if (error) throw new Error(error.code === '23505' ? 'That code is already used. Choose another one.' : error.message);
  return data;
}
async function readAll<T>(query: (from: number, to: number) => PromiseLike<Result<unknown>>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    const page = check(await query(from, from + 999)) as T[];
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

export async function loadReferrals() {
  const [links, items, conversions, payouts, orders, added] = await Promise.all([
    readAll<ReferralLink>((a, b) => supabase.from('referral_links').select('id,name,contact,note,code,active').order('created_at', { ascending: false }).order('id').range(a, b)),
    readAll<ReferralItem>((a, b) => supabase.from('referral_items').select('linkId:link_id,sku,reward').order('link_id').order('sku').range(a, b)),
    readAll<Conversion>((a, b) =>
      supabase.from('referral_conversions').select('id,linkId:link_id,orderId:order_id,orderNo:order_no,sku,qty,rewardEach:reward_each,rewardTotal:reward_total,createdAt:created_at').order('id', { ascending: false }).range(a, b),
    ),
    readAll<Payout>((a, b) => supabase.from('referral_payouts').select('id,linkId:link_id,amount,note,createdBy:created_by,paidAt:paid_at').order('paid_at', { ascending: false }).order('id').range(a, b)),
    readAll<OrderState>((a, b) => supabase.from('online_orders').select('id,status,fulfillment:fulfillment_status,refund:refund_status').order('id').range(a, b)),
    readAll<{ sku: string; createdAt: string }>((a, b) => supabase.from('inventory').select('sku,createdAt:created_at').order('sku').range(a, b)),
  ]);
  return { links, items, conversions, payouts, orders, added };
}

export async function saveReferral(link: Omit<ReferralLink, 'id' | 'active'>, rewards: Record<string, number>, id: string | null): Promise<void> {
  const row = { name: link.name.trim(), contact: link.contact?.trim() ?? '', note: link.note?.trim() ?? '', code: link.code };
  const saved = check(
    id === null
      ? await supabase.from('referral_links').insert(row).select('id').single()
      : await supabase.from('referral_links').update(row).eq('id', id).select('id').single(),
  ) as { id: string };
  const rows = Object.entries(rewards).map(([sku, reward]) => ({ link_id: saved.id, sku, reward }));
  const old = check(await supabase.from('referral_items').select('sku').eq('link_id', saved.id)) as { sku: string }[];
  // Add and update first, remove afterwards, so a failure never empties the list.
  const problem = 'The link was saved but its items were not. Open it and save again.';
  if (rows.length && (await supabase.from('referral_items').upsert(rows, { onConflict: 'link_id,sku' })).error) throw new Error(problem);
  const gone = old.map((r) => r.sku).filter((sku) => !(sku in rewards));
  if (gone.length && (await supabase.from('referral_items').delete().eq('link_id', saved.id).in('sku', gone)).error) throw new Error(problem);
}

export async function setReferralActive(id: string, active: boolean): Promise<void> {
  check(await supabase.from('referral_links').update({ active }).eq('id', id).select('id').single());
}
export async function deleteReferral(id: string): Promise<void> {
  check(await supabase.from('referral_links').delete().eq('id', id).select('id').single());
}
export async function recordPayout(linkId: string, amount: number, note: string, email: string): Promise<void> {
  check(await supabase.from('referral_payouts').insert({ link_id: linkId, amount, note: note.trim(), created_by: email }));
}
export async function deletePayout(id: string): Promise<void> {
  check(await supabase.from('referral_payouts').delete().eq('id', id).select('id').single());
}
