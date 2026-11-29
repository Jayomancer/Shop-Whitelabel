import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { addMany, addToCart, cartProfit, consignSplit, findByCode, linesProblem, restoreLine } from '../core/cart';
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
import { useApp } from '../ui/app-context';
import { readDevice, writeDevice } from '../ui/device';
import { InvoiceFiles } from '../ui/InvoiceFiles';
import { ItemPicker } from './pos/ItemPicker';
import { DateInput } from '../ui/DateInput';

export const CART_KEY = 'pos-cart';
/** How many items the sales screen can list at once. */
const PAGE_SIZES = [12, 24, 48, 96];
/** How long the Undo message stays after removing a line. */
const UNDO_MS = 5000;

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
  const [size, setSize] = useState(() => {
    const kept = readDevice<number>('posSize', 24);
    return PAGE_SIZES.includes(kept) ? kept : 24;
  });
  const [limit, setLimit] = useState(size);
  const [customer, setCustomer] = useState('');
  const [status, setStatus] = useState<SaleStatus>('Reserved');
  const [date, setDate] = useState(today);
  const [comments, setComments] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ invoice: Invoice; info: ReceiptInfo | null } | null>(null);
  const { flags, role } = useApp();
  const [picking, setPicking] = useState(false);
  const [removed, setRemoved] = useState<{ line: Line; index: number } | null>(null);
  const [last, setLast] = useState<Invoice | null>(null);

  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removed]);
  const donePrinting = useCallback(() => setReceipt(null), []);

  useEffect(() => {
    try {
      sessionStorage.setItem(CART_KEY, JSON.stringify(cart));
    } catch {
      /* private browsing: the cart stays in memory */
    }
  }, [cart]);

  const items = data?.items ?? [];
  const found = items.filter((i) => i.stock > 0 && matches(query, i.name, i.sku, i.category));
  const shown = found.slice(0, limit);
  const totals = cartTotals(cart.map((l) => ({ ...l, quantity: l.quantity || 0 })));

  function add(item: Item) {
    const next = addToCart(cart, item);
    setCart(next.cart);
    setError(next.problem);
    setSaved('');
  }

  function addSeveral(picked: Item[]) {
    const next = addMany(cart, picked);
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
      setRemoved(null);
      setLast(null);
      setCustomer('');
      setComments('');
      setSaved(invoiceNo);
      await reload();
      // Only needed for the download buttons, so a failure here is not a failed sale.
      if (flags.invoicefiles) listSales().then((rows) => setLast(groupInvoices(rows).find((i) => i.invoiceNo === invoiceNo) ?? null), () => {});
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

  const split = flags.consignment && role !== 'cashier' ? consignSplit(cart) : null;
  const showCost = flags.poscost && role !== 'cashier';
  const earned = cartProfit(cart);

  return (
    <>
      <Banner title="Point of sale">Search or scan an item, then save the sale.</Banner>
      {loadError && <p className="error" role="alert">{loadError} <button onClick={() => void reload()}>Try again</button></p>}
      <div className="pos">
        <form id="cart" className="card" onSubmit={submit}>
          <div className="cart-top">
            <h2>Cart{cart.length > 0 && ` (${cart.length})`}</h2>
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
              <label>Date<DateInput required value={date} onChange={setDate} /></label>
            </div>
          </div>
          <div className="cart-body">
            {saved && (
              <p className="success" role="status">
                Sale saved as {saved}. <button type="button" onClick={() => void print(saved)}>Print receipt</button>
              </p>
            )}
            {last && saved && <InvoiceFiles invoice={last} />}
            {!cart.length && <p className="muted">Select an item to start a sale.</p>}
            <ul className="cart-lines">
              {cart.map((line, index) => (
                <LineEditor key={line.sku} line={line} showCost={showCost} onChange={(next) => setCart(cart.map((l, i) => (i === index ? next : l)))} onRemove={() => { setRemoved({ line, index }); setCart(cart.filter((_, i) => i !== index)); }} />
              ))}
            </ul>
            {split && (
              <div className="hint warn">
                <strong>Consigned items</strong>
                <dl>
                  <dt>Sold for</dt><dd>{amount(split.total)}</dd>
                  <dt>Consignors get ({split.owedPercent}%)</dt><dd>{amount(split.owed)}</dd>
                  <dt>Shop keeps</dt><dd>{amount(split.cut)}</dd>
                </dl>
              </div>
            )}
            <label>Notes<textarea rows={1} value={comments} onChange={(e) => setComments(e.target.value)} /></label>
          </div>
          <div className="cart-foot">
            <dl>
              {totals.discount > 0 && (
                <>
                  <dt>Subtotal</dt><dd>{amount(totals.subtotal)}</dd>
                  <dt>Discount</dt><dd>−{amount(totals.discount)}</dd>
                </>
              )}
              <dt className="total">Total</dt><dd className="total">{amount(totals.total)}</dd>
              {showCost && (
                <>
                  <dt>{cart.some((l) => l.isConsigned) ? 'Cost and consignor shares' : 'Cost'}</dt><dd>{amount(earned.cost)}</dd>
                  <dt>Profit (total − cost)</dt><dd className={earned.profit < 0 ? 'error' : undefined}>{amount(earned.profit)}</dd>
                </>
              )}
            </dl>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="accent" disabled={busy || !cart.length || !data}>{busy ? 'Saving…' : 'Save sale'}</button>
          </div>
        </form>
        <section className="stack">
          <form className="filters" onSubmit={search}>
            <input type="search" aria-label="Search or scan an item" placeholder="Search or scan an item" autoFocus value={query} onChange={(e) => { setQuery(e.target.value); setLimit(size); }} />
            <button>Add</button>
            <select aria-label="Items to show" value={size} onChange={(e) => { const next = Number(e.target.value); setSize(next); setLimit(next); writeDevice('posSize', next); }}>
              {PAGE_SIZES.map((n) => <option key={n} value={n}>Show {n}</option>)}
            </select>
            {flags.itempicker && <button type="button" disabled={!data} onClick={() => setPicking(true)}>View all items</button>}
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
                  {showCost && !item.isConsigned && <small className="muted">Cost {amount(item.costPrice)}, profit {amount(item.price - item.costPrice)}</small>}
                  {showCost && item.isConsigned && <small className="muted">Consigned</small>}
                </button>
              </li>
            ))}
          </ul>
          {found.length > 0 && (
            <div className="row">
              <small className="muted">Showing {shown.length} of {found.length} in stock</small>
              {found.length > shown.length && <button type="button" onClick={() => setLimit(limit + size)}>Show more</button>}
            </div>
          )}
          {cart.length > 0 && (
            <button type="button" className="primary cart-jump" onClick={() => document.getElementById('cart')?.scrollIntoView()}>
              View cart ({cart.length}), {amount(totals.total)}
            </button>
          )}
        </section>
      </div>
      {removed && (
        <div className="toast undo" role="status">
          <span>Removed {removed.line.name}</span>
          <button type="button" className="primary" onClick={() => { setCart(restoreLine(cart, removed.line, removed.index)); setRemoved(null); }}>Undo</button>
        </div>
      )}
      {picking && <ItemPicker items={items} showCost={showCost} onClose={() => setPicking(false)} onPick={(item) => { add(item); setPicking(false); }} onPickMany={(picked) => { addSeveral(picked); setPicking(false); }} />}
      {receipt && <Print onDone={donePrinting}><Receipt {...receipt} /></Print>}
    </>
  );
}
