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

export async function saveConsignorDefaults(defaults: Record<string, number>): Promise<void> {
  check(await supabase.from('settings').upsert({ key: 'consignorDefaults', value: JSON.stringify(defaults) }, { onConflict: 'key' }));
}
