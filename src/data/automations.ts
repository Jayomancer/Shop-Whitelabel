import { readDays, type AutomationDays, type PriceDrops, type SlowItem } from '../core/automations';
import { parseObject } from '../core/format';
import { today } from '../core/sales';
import { saveItemChange } from './api';
import { readSettings, saveSettings } from './settings';
import { supabase } from './supabase';

const KEYS: Record<keyof AutomationDays, string> = { unpaid: 'unpaidOrderDays', slow: 'slowItemDays', payout: 'payoutDays' };

export async function loadAutomations(): Promise<{ days: AutomationDays; drops: PriceDrops }> {
  const saved = await readSettings([...Object.values(KEYS), 'priceDrops']);
  const day = (key: keyof AutomationDays) => readDays(key, saved[KEYS[key]]);
  return { days: { unpaid: day('unpaid'), slow: day('slow'), payout: day('payout') }, drops: parseObject(saved.priceDrops) as PriceDrops };
}

export const saveAutomationDays = (key: keyof AutomationDays, days: number) => saveSettings({ [KEYS[key]]: String(days) });

/** Lowers the prices one by one, then remembers the day so the same items are not suggested again tomorrow. */
export async function lowerPrices(changes: { slow: SlowItem; price: number }[]): Promise<void> {
  const done: string[] = [];
  try {
    for (const { slow, price } of changes) {
      await saveItemChange(slow.item, { price });
      done.push(slow.item.sku);
    }
  } finally {
    if (done.length) {
      const { drops } = await loadAutomations();
      await saveSettings({ priceDrops: JSON.stringify({ ...drops, ...Object.fromEntries(done.map((sku) => [sku, today()])) }) });
    }
  }
}

/** When each open confirmed order was confirmed. Empty until database update 0009 has been run. */
export async function loadConfirmedTimes(): Promise<string[] | null> {
  const { data, error } = await supabase.from('online_orders').select('at:confirmed_at').eq('status', 'confirmed').not('confirmed_at', 'is', null);
  return error ? null : data.map((r) => String(r.at));
}
