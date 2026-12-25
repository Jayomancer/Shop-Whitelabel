import { useCallback, useState } from 'react';
import { slowItems } from '../../core/automations';
import type { Item } from '../../core/items';
import { today } from '../../core/sales';
import { listSales } from '../../data/api';
import { loadAutomations, lowerPrices } from '../../data/automations';
import { useApp } from '../../ui/app-context';
import { Dialog } from '../../ui/Dialog';
import { amount } from '../../ui/money';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';
import { CaptionDialog } from './CaptionDialog';

/** Items that have not sold for a while, with a lower price to accept or change. Nothing changes until it is approved. */
export function SlowItems({ items, onClose, onDone }: { items: Item[]; onClose: () => void; onDone: () => void }) {
  const load = useCallback(async () => {
    const [sales, auto] = await Promise.all([listSales(), loadAutomations()]);
    return { sales, ...auto };
  }, []);
  const { data, error, reload } = useLoad(load);
  const [chosen, setChosen] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [lowered, setLowered] = useState<string[]>([]);
  const [captioning, setCaptioning] = useState<Item | null>(null);
  const { flags } = useApp();
  const save = useAction();
  const list = data ? slowItems(items, data.sales, data.drops, today(), data.days.slow) : [];
  const picked = list.filter((s) => chosen.includes(s.item.sku));
  const priceOf = (sku: string, suggested: number | null) => prices[sku] ?? (suggested === null ? '' : String(suggested));

  async function apply() {
    const changes = picked.map((slow) => ({ slow, price: Number(priceOf(slow.item.sku, slow.suggested)) }));
    const wrong = changes.find((c) => !(c.price > 0 && c.price < c.slow.item.price));
    if (wrong) return void save.run(() => Promise.reject(new Error(`Enter a price lower than ${amount(wrong.slow.item.price)} for ${wrong.slow.item.name}`)), '');
    const loss = changes.filter((c) => c.price < c.slow.item.costPrice).length;
    if (!window.confirm(`Lower the price of ${changes.length} ${changes.length === 1 ? 'item' : 'items'}? Shoppers see the new price right away.${loss ? `\n\n${loss} will sell below cost.` : ''}`)) return;
    const ok = await save.run(() => lowerPrices(changes), `Lowered ${changes.length} ${changes.length === 1 ? 'price' : 'prices'}.`);
    if (ok) setLowered(changes.map((c) => c.slow.item.sku));
    setChosen([]);
    setPrices({});
    onDone();
    await reload();
  }

  return (
    <Dialog title="Slow items" onClose={onClose}>
      <div className="stack">
        {data && <p className="muted">In stock with no sale for {data.days.slow} days or more. Tick the ones to lower. After a price drop, the count starts again.</p>}
        <Status error={error} loading={!data} onRetry={reload} />
        {data && !list.length && !save.message && <p className="success">Nothing is slow right now.</p>}
        <ul className="slow-list">
          {list.map(({ item, days, suggested }) => (
            <li key={item.sku}>
              <label className="check">
                <input type="checkbox" checked={chosen.includes(item.sku)} onChange={() => setChosen((c) => (c.includes(item.sku) ? c.filter((s) => s !== item.sku) : [...c, item.sku]))} />
                <span><strong>{item.name}</strong><small className="muted">{days} days, now {amount(item.price)}{item.costPrice > 0 && `, cost ${amount(item.costPrice)}`}{suggested === null && '. Already at cost'}</small></span>
              </label>
              <input type="number" min="0" step="0.01" inputMode="decimal" aria-label={`New price for ${item.name}`} placeholder="New price" value={priceOf(item.sku, suggested)} onChange={(e) => setPrices({ ...prices, [item.sku]: e.target.value })} />
            </li>
          ))}
        </ul>
        <Status message={save.message} />
        {flags.captions && lowered.length > 0 && (
          <section className="stack">
            <h3>Tell your Facebook followers</h3>
            {items.filter((i) => lowered.includes(i.sku)).map((i) => (
              <div className="row" key={i.sku}><span>{i.name}</span><button type="button" onClick={() => setCaptioning(i)}>Caption</button></div>
            ))}
          </section>
        )}
        {list.length > 0 && (
          <div className="row">
            <button type="button" onClick={() => setChosen(picked.length ? [] : list.filter((s) => s.suggested !== null).map((s) => s.item.sku))}>{picked.length ? 'Clear' : 'Select all'}</button>
            <button type="button" className="primary" disabled={!picked.length || save.busy} onClick={() => void apply()}>{save.busy ? 'Saving…' : `Lower ${picked.length || ''} ${picked.length === 1 ? 'price' : 'prices'}`.replace('  ', ' ')}</button>
          </div>
        )}
      </div>
      {captioning && <CaptionDialog item={captioning} onClose={() => setCaptioning(null)} />}
    </Dialog>
  );
}
