import type { batchPayload, LiveSettings } from '../core/live';
import { loadPageConfig } from './pages';
import { supabase } from './supabase';

/** Saves one reserved invoice per customer. The database saves every row or none. */
export async function recordBatch(rows: ReturnType<typeof batchPayload>, date: string, miners: string[] = []): Promise<string[]> {
  const { data, error } = await supabase.rpc('record_batch_transactions', { p_tx_mode: 'Live', p_items: rows, p_date: date });
  if (error) throw new Error(error.message);
  // The sales are saved by now, so a name that cannot be added is not worth failing over.
  if (miners.length) await supabase.from('customers').upsert(miners.map((name) => ({ name })), { onConflict: 'name', ignoreDuplicates: true });
  return (data as { invoiceNos: string[] }).invoiceNos;
}

/** Changes only the live settings, keeping the rest of the published page as it is now. */
export async function saveLiveSettings(live: LiveSettings): Promise<void> {
  const config = await loadPageConfig();
  const { data, error } = await supabase.from('store_page_config').upsert({ id: true, config: { ...config, live }, updated_at: new Date().toISOString() }, { onConflict: 'id' }).select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('The settings were not saved. Only admins can change them.');
}
