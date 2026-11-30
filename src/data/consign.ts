import { owedFor, type ConsignRow, type TermType } from '../core/consign';
import { dayKey } from '../core/finance';
import { money } from '../core/sales';
import { supabase } from './supabase';

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data;
}

/** Saves the terms agreed for one sale, with whether the consignor has been paid. */
export async function saveSettlement(row: ConsignRow, type: TermType, value: number, remitted: boolean): Promise<void> {
  const owed = owedFor(row.price, type, value);
  check(
    await supabase.from('consignment_settlements').upsert(
      {
        sale_id: String(row.sale.id),
        invoice_no: row.sale.invoiceNo,
        sale_date: dayKey(row.sale.date) ? row.sale.date : null,
        item_name: row.sale.itemName,
        sku: row.sale.sku,
        consignor_name: row.consignor,
        quantity: row.sale.quantity,
        cost_price: Number(row.sale.totalCost) || 0,
        settlement_type: type,
        settlement_value: value,
        sale_price: row.price,
        owed_amount: owed,
        shop_share_amount: money(row.price - owed),
        status: remitted ? 'remitted' : 'pending',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'sale_id' },
    ),
  );
  // The previous app also reads this column on the sale itself.
  await supabase.from('sales').update({ consign_remitted: remitted }).eq('id', row.sale.id);
}

/** Goes back to the terms recorded with the sale. */
export async function resetSettlement(row: ConsignRow): Promise<void> {
  check(await supabase.from('consignment_settlements').delete().eq('sale_id', String(row.sale.id)));
  check(await supabase.from('sales').update({ consign_remitted: row.remitted }).eq('id', row.sale.id));
}

/** Items with a supplier name, and the saved split for each consignor. */
export async function loadConsignors() {
  const items: { supplierName: string; consigned: boolean; sku: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const rows = check(await supabase.from('inventory').select('sku,supplierName:supplier_name,consigned:is_consigned').not('supplier_name', 'is', null).order('sku').range(from, from + 999)) ?? [];
    items.push(...rows.map((r) => ({ sku: String(r.sku), supplierName: String(r.supplierName ?? ''), consigned: !!r.consigned })));
    if (rows.length < 1000) break;
  }
  return { items, defaults: await loadConsignorDefaults() };
}

/** Each consignor's usual share, by name. */
export async function loadConsignorDefaults(): Promise<Record<string, number>> {
  const saved = check(await supabase.from('settings').select('value').eq('key', 'consignorDefaults').maybeSingle());
  let defaults: Record<string, number> = {};
  try {
    const value: unknown = JSON.parse(saved?.value ?? '{}');
    if (value && typeof value === 'object') defaults = value as Record<string, number>;
  } catch {
    /* An unreadable setting counts as empty. */
  }
  return defaults;
}

/** Puts the new name on every item that had the old one. */
export async function renameSupplier(skus: string[], name: string): Promise<void> {
  for (let i = 0; i < skus.length; i += 200) {
    check(await supabase.from('inventory').update({ supplier_name: name }).in('sku', skus.slice(i, i + 200)));
  }
}

export async function saveConsignorDefaults(defaults: Record<string, number>): Promise<void> {
  check(await supabase.from('settings').upsert({ key: 'consignorDefaults', value: JSON.stringify(defaults) }, { onConflict: 'key' }));
}
