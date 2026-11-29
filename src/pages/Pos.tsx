import { useState } from 'react';
import { cartTotal, lineTotal } from '../domain/pricing';
import type { CartLine, DiscountType, Item } from '../domain/types';
import { listItems, recordSale } from '../lib/api';
import { useApp } from '../lib/app-context';
import { formatMoney } from '../lib/brand';
import { matches } from '../lib/search';
import { errorText, useLoad } from '../lib/use-load';

const NONE: Item[] = [];

export function Pos() {
  const { brand, flags } = useApp();
  const { data: items, error, loading, reload } = useLoad(listItems, NONE);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customer, setCustomer] = useState('');
  const [comments, setComments] = useState('');
  const [status, setStatus] = useState<'Paid' | 'Reserved'>('Paid');
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const available = items.filter((i) => i.stock > 0 && matches(query, i.sku, i.name, i.category));
  const total = cartTotal(cart, flags.discounts);

  function add(item: Item) {
    setMessage(null);
    setCart((prev) => {
      if (prev.some((l) => l.sku === item.sku)) {
        return prev.map((l) => (l.sku === item.sku ? { ...l, quantity: Math.min(l.stock, l.quantity + 1) } : l));
      }
      return [...prev, { sku: item.sku, name: item.name, unitPrice: item.price, quantity: 1, stock: item.stock, discountType: 'none', discountValue: 0 }];
    });
  }

  const change = (sku: string, patch: Partial<CartLine>) => setCart((prev) => prev.map((l) => (l.sku === sku ? { ...l, ...patch } : l)));

  async function checkout() {
    if (!customer.trim()) return setMessage({ text: 'Enter the customer name.', bad: true });
    if (cart.some((l) => !Number.isInteger(l.quantity) || l.quantity < 1 || l.quantity > l.stock || !(l.unitPrice >= 0))) {
      return setMessage({ text: 'Check the quantity and price of each item.', bad: true });
    }
    setBusy(true);
    try {
      const invoice = await recordSale({
        customerName: customer,
        comments,
        status: flags.reservations ? status : 'Paid',
        lines: flags.discounts ? cart : cart.map((l) => ({ ...l, discountType: 'none', discountValue: 0 })),
      });
      setCart([]);
      setCustomer('');
      setComments('');
      setStatus('Paid');
      setMessage({ text: `Saved ${invoice}.`, bad: false });
      await reload();
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="pos">
      <div className="stack">
        <h1>Sell</h1>
        <input type="search" placeholder="Search name, SKU or category" aria-label="Search items" value={query} onChange={(e) => setQuery(e.target.value)} />
        {error && <p className="error" role="alert">{error}</p>}
        {loading && <p>Loading…</p>}
        {!loading && available.length === 0 && <p className="muted">No items in stock match.</p>}
        <div className="products">
          {available.map((i) => (
            <button key={i.sku} className="product" onClick={() => add(i)}>
              {i.imageUrl && <img src={i.imageUrl} alt="" loading="lazy" />}
              <span>{i.name}</span>
              <small className="muted">{i.sku} · {i.stock} left</small>
              <strong>{formatMoney(i.price, brand)}</strong>
            </button>
          ))}
        </div>
      </div>

      <aside className="card stack">
        <h2>Cart</h2>
        {cart.length === 0 && <p className="muted">Tap an item to add it.</p>}
        {cart.map((l) => (
          <div key={l.sku} className="cart-line">
            <div className="row">
              <strong>{l.name}</strong>
              <button aria-label={`Remove ${l.name}`} onClick={() => setCart((prev) => prev.filter((x) => x.sku !== l.sku))}>✕</button>
            </div>
            <div className="grid compact">
              <label>Qty<input type="number" min="1" max={l.stock} value={Number.isNaN(l.quantity) ? '' : l.quantity} onChange={(e) => change(l.sku, { quantity: e.target.valueAsNumber })} /></label>
              <label>Price<input type="number" min="0" step="0.01" value={Number.isNaN(l.unitPrice) ? '' : l.unitPrice} onChange={(e) => change(l.sku, { unitPrice: e.target.valueAsNumber })} /></label>
              {flags.discounts && (
                <>
                  <label>
                    Discount
                    <select value={l.discountType} onChange={(e) => change(l.sku, { discountType: e.target.value as DiscountType, discountValue: 0 })}>
                      <option value="none">None</option>
                      <option value="fixed">Amount</option>
                      <option value="percent">Percent</option>
                    </select>
                  </label>
                  {l.discountType !== 'none' && (
                    <label>Value<input type="number" min="0" step="0.01" value={l.discountValue || ''} onChange={(e) => change(l.sku, { discountValue: Number(e.target.value) })} /></label>
                  )}
                </>
              )}
            </div>
            <div className="num">{formatMoney(lineTotal(l, flags.discounts) || 0, brand)}</div>
          </div>
        ))}
        <label>Customer name<input value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
        {flags.reservations && (
          <label>
            Payment
            <select value={status} onChange={(e) => setStatus(e.target.value as 'Paid' | 'Reserved')}>
              <option value="Paid">Paid</option>
              <option value="Reserved">Reserved (unpaid)</option>
            </select>
          </label>
        )}
        <label>Notes<input value={comments} onChange={(e) => setComments(e.target.value)} /></label>
        <div className="row total"><span>Total</span><strong>{formatMoney(total || 0, brand)}</strong></div>
        {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
        <button className="primary" disabled={busy || cart.length === 0} onClick={() => void checkout()}>{busy ? 'Saving…' : 'Complete sale'}</button>
      </aside>
    </section>
  );
}
