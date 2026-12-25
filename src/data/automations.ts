import { addDay, readDays, type AutomationDays, type PriceDrops, type SlowItem } from '../core/automations';
import { parseObject } from '../core/format';
import { today } from '../core/sales';
import { saveItemChange, setOldPrices } from './api';
import { readSettings, saveSettings } from './settings';
import { supabase } from './supabase';

const KEYS: Record<keyof AutomationDays, string> = { unpaid: 'unpaidOrderDays', slow: 'slowItemDays', payout: 'payoutDays' };

export async function loadAutomations(): Promise<{ days: AutomationDays; drops: PriceDrops; posted: PriceDrops; backup: string }> {
  const saved = await readSettings([...Object.values(KEYS), 'priceDrops', 'postedItems', 'lastBackup']);
  const day = (key: keyof AutomationDays) => readDays(key, saved[KEYS[key]]);
  return { days: { unpaid: day('unpaid'), slow: day('slow'), payout: day('payout') }, drops: parseObject(saved.priceDrops) as PriceDrops, posted: parseObject(saved.postedItems) as PriceDrops, backup: saved.lastBackup ?? '' };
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
      await setOldPrices(changes.filter((c) => done.includes(c.slow.item.sku)).map((c) => c.slow.item));
      const { drops } = await loadAutomations();
      await saveSettings({ priceDrops: JSON.stringify(addDay(drops, done, today(), 400)) });
    }
  }
}

/** When each unpaid confirmed order was confirmed. Null until database update 0009 has been run. */
export async function loadConfirmedTimes(): Promise<string[] | null> {
  const { data, error } = await supabase.from('online_orders').select('at:confirmed_at').eq('status', 'confirmed').not('confirmed_at', 'is', null).is('paid_at', null);
  return error ? null : data.map((r) => String(r.at));
}

/** Remembers that a caption was copied today, so other items are picked next. */
export async function markPosted(sku: string): Promise<void> {
  const { posted } = await loadAutomations();
  await saveSettings({ postedItems: JSON.stringify(addDay(posted, [sku], today(), 60)) });
}

export const markBackup = () => saveSettings({ lastBackup: today() });
