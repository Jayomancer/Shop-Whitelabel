import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { addToCart, findByCode, linesProblem } from '../core/cart';
import { errorText, matches } from '../core/format';
import type { Item } from '../core/items';
import { cartTotals, groupInvoices, today, toPayload, toStoredDate, type Invoice, type Line, type SaleStatus } from '../core/sales';
import { listCustomerNames, listItems, listSales, recordSale } from '../data/api';
import { Banner } from '../ui/Banner';
import { LineEditor } from '../ui/LineEditor';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Receipt } from '../ui/Receipt';
import { loadReceiptInfo, type ReceiptInfo } from '../data/settings';
import { useLoad } from '../ui/use-load';

export const CART_KEY = 'pos-cart';

/** The cart survives switching tabs or refreshing, until the sale is saved or the user signs out. */
function savedCart(): Line[] {
  try {
    const value: unknown = JSON.parse(sessionStorage.getItem(CART_KEY) ?? '[]');
    return Array.isArray(value) ? (value as Line[]) : [];
  } catch {
    return [];
  }
}

async function loadPos() {
  const [items, customers] = await Promise.all([listItems(), listCustomerNames()]);
  return { items, customers };
}

export function Pos() {
  const { data, error: loadError, reload } = useLoad(loadPos);
  const [cart, setCart] = useState<Line[]>(savedCart);
  const [query, setQuery] = useState('');
  const [customer, setCustomer] = useState('');
  const [status, setStatus] = useState<SaleStatus>('Reserved');
  const [date, setDate] = useState(today);
  const [comments, setComments] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ invoice: Invoice; info: ReceiptInfo | null } | null>(null);
  const donePrinting = useCallback(() => setReceipt(null), []);

  useEffect(() => {
    try {
      sessionStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* private browsing: the cart stays in memory */
    }
  }, [cart]);

  const items = data?.items ?? [];
  const shown = items.filter((i) => i.stock > 0 && matches(query, i.name, i.sku, i.category)).slice(0, 60);
  const totals = cartTotals(cart.map((l) => ({ ...l, quantity: l.quantity || 0 })));

  function add(item: Item) {
    const next = addToCart(cart, item);
    setCart(next.cart);
    setError(next.problem);
    setSaved('');
  }

  /** Barcode scanners type the code and press Enter. */
  function search(e: FormEvent) {
    e.preventDefault();
    const item = findByCode(items, query) ?? (shown.length === 1 ? shown[0] : undefined);
    if (item) {
      add(item);
      setQuery('');
    } else setError(query.trim() ? 'No single item matches. Pick one from the list.' : '');
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    setSaved('');
    try {
      // Check against fresh stock; the database checks again while saving.
      const fresh = await listItems();
      const problem = !customer.trim() ? 'Enter the customer name.' : linesProblem(cart, fresh);
      if (problem) throw new Error(problem);
      const invoiceNo = await recordSale({ customer, status, comments, date: toStoredDate(date), lines: cart.map((l) => toPayload(l)) });
      setCart([]);
      setCustomer('');
      setComments('');
      setSaved(invoiceNo);
      await reload();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  async function print(invoiceNo: string) {
    try {
      const invoice = groupInvoices(await listSales()).find((i) => i.invoiceNo === invoiceNo);
      if (invoice) setReceipt({ invoice, info: await loadReceiptInfo(invoice.customerName) });
    } catch (e) {
      setError(errorText(e));
    }
  }

  return (
    <>
      <Banner title="Point of sale">Search or scan an item, then save the sale.</Banner>
      {loadError && <p className="error" role="alert">{loadError} <button onClick={() => void reload()}>Try again</button></p>}
      <div className="pos">
        <section className="stack">
          <form className="filters" onSubmit={search}>
            <input type="search" aria-label="Search or scan an item" placeholder="Search or scan an item" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} />
            <button>Add</button>
          </form>
          {!data && !loadError && <p className="muted">Loading items…</p>}
          {data && !shown.length && <p className="muted">No items in stock match.</p>}
          <ul className="products">
            {shown.map((item) => (
              <li key={item.sku}>
                <button type="button" className="card product" onClick={() => add(item)}>
                  {item.photos[0] ? <img src={item.photos[0]} alt="" loading="lazy" /> : <span className="no-photo">No photo</span>}
                  <strong>{item.name}</strong>
                  <span className="price">{amount(item.price)}</span>
                  <small className="muted">{item.stock} in stock</small>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <form id="cart" className="card" onSubmit={submit}>
          <h2>Cart</h2>
          {saved && (
            <p className="success" role="status">
              Sale saved as {saved}. <button type="button" onClick={() => void print(saved)}>Print receipt</button>
            </p>
          )}
          {!cart.length && <p className="muted">Select an item to start a sale.</p>}
          <ul>
            {cart.map((line, index) => (
              <LineEditor key={line.sku} line={line} onChange={(next) => setCart(cart.map((l, i) => (i === index ? next : l)))} onRemove={() => setCart(cart.filter((_, i) => i !== index))} />
            ))}
          </ul>
          <label>Customer name<input list="customers" required value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
          <datalist id="customers">{data?.customers.map((c) => <option key={c} value={c} />)}</datalist>
          <div className="fields">
            <label>
              Payment
              <select value={status} onChange={(e) => setStatus(e.target.value as SaleStatus)}>
                <option value="Reserved">Reserved (not paid)</option>
                <option value="Paid">Paid</option>
              </select>
            </label>
            <label>Date<input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></label>
          </div>
          <label>Notes<textarea rows={2} value={comments} onChange={(e) => setComments(e.target.value)} /></label>
          <dl>
            <dt>Subtotal</dt><dd>{amount(totals.subtotal)}</dd>
            <dt>Discount</dt><dd>{amount(totals.discount)}</dd>
            <dt className="total">Total</dt><dd className="total">{amount(totals.total)}</dd>
            <dt>Estimated margin</dt><dd>{amount(totals.margin)}</dd>
          </dl>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="accent" disabled={busy || !cart.length || !data}>{busy ? 'Saving…' : 'Save sale'}</button>
        </form>
      </div>
      {cart.length > 0 && (
        <button type="button" className="primary cart-jump" onClick={() => document.getElementById('cart')?.scrollIntoView()}>
          View cart ({cart.length}), {amount(totals.total)}
        </button>
      )}
      {receipt && <Print onDone={donePrinting}><Receipt {...receipt} /></Print>}
    </>
  );
}
