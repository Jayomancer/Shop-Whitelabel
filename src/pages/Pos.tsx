import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { addMany, addToCart, cartProfit, consignSplit, findByCode, linesProblem, restoreLine } from '../core/cart';
import { errorText, matches } from '../core/format';
import type { Item } from '../core/items';
import { orderCounts } from '../core/finance';
import { cartTotals, groupInvoices, today, toPayload, toStoredDate, type Invoice, type Line, type SaleStatus } from '../core/sales';
import { listCustomerNames, listItems, listSales, recordSale } from '../data/api';
import { Banner } from '../ui/Banner';
import { NamePicker } from '../ui/NamePicker';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Receipt } from '../ui/Receipt';
import { loadReceiptInfo, type ReceiptInfo } from '../data/settings';
import { useLoad } from '../ui/use-load';
import { useApp } from '../ui/app-context';
import { readDevice, writeDevice } from '../ui/device';
import { InvoiceFiles } from '../ui/InvoiceFiles';
import { ItemPicker } from './pos/ItemPicker';
import { CartLine } from './pos/CartLine';
import { DateInput } from '../ui/DateInput';
import { SearchBox } from '../ui/SearchBox';
import { LayoutSwitch } from '../ui/LayoutSwitch';
import { ItemRows } from './pos/ItemRows';

export const CART_KEY = 'pos-cart';
/** How many items the sales screen can list at once. */
const PAGE_SIZES = [12, 24, 48, 96];
/** How long the Undo message stays after removing a line or clearing the cart. */
const UNDO_MS = 3000;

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

/** For the order counts in the customer list; the screen works without them. */
async function loadCounts() {
  const count = orderCounts(groupInvoices(await listSales()));
  return { count };
}

export function Pos() {
  const { data, error: loadError, reload } = useLoad(loadPos);
  const { data: counts, reload: recount } = useLoad(loadCounts);
  const [cart, setCart] = useState<Line[]>(savedCart);
  const [query, setQuery] = useState('');
  const [size, setSize] = useState(() => {
    const kept = readDevice<number>('posSize', 24);
    return PAGE_SIZES.includes(kept) ? kept : 24;
  });
  const [limit, setLimit] = useState(size);
  const [asTable, setAsTable] = useState(() => readDevice<string>('posLayout', 'cards') === 'table');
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
  const [removed, setRemoved] = useState<{ id: number; text: string; undo: () => void } | null>(null);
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
  const filled = cart.length > 0 || customer !== '' || comments !== '' || status !== 'Reserved' || date !== today();
  const units = cart.reduce((sum, l) => sum + (l.quantity || 0), 0);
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

  function removeLine(line: Line, index: number) {
    setCart((now) => now.filter((l) => l.sku !== line.sku));
    setRemoved({ id: Date.now(), text: `Removed ${line.name}`, undo: () => setCart((now) => restoreLine(now, line, index)) });
    setError('');
  }

  /** Empties the whole sale: items, customer, payment, date and notes. */
  function clearAll() {
    const was = { cart, customer, status, date, comments };
    setCart([]);
    setCustomer('');
    setStatus('Reserved');
    setDate(today());
    setComments('');
    setError('');
    // Anything added or typed after clearing is kept.
    setRemoved({
      id: Date.now(),
      text: 'Cleared everything',
      undo: () => {
        setCart((now) => was.cart.reduceRight((lines, line) => restoreLine(lines, line, 0), now));
        setCustomer((now) => now || was.customer);
        setStatus(was.status);
        setDate(was.date);
        setComments((now) => now || was.comments);
      },
    });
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
      void recount();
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
  const table = flags.postable && asTable;

  return (
    <>
      <Banner title="Point of sale">Search or scan an item, then save the sale.</Banner>
      {loadError && <p className="error" role="alert">{loadError} <button onClick={() => void reload()}>Try again</button></p>}
      <div className="pos">
        <form id="cart" className="card" onSubmit={submit}>
          <div className="cart-head">
            <h2>Cart</h2>
            {cart.length > 0 && <span className="count">{units} {units === 1 ? 'item' : 'items'}</span>}
            {filled && <button type="button" onClick={clearAll}>Clear all</button>}
          </div>
          <div className="cart-top">
            <NamePicker label="Customer name" hideLabel required options={data?.customers ?? []} note={counts?.count} value={customer} onChange={setCustomer} />
            <div className="cart-pay">
              <div className="segmented" role="group" aria-label="Payment">
                {(['Reserved', 'Paid'] as const).map((s) => <button key={s} type="button" aria-pressed={status === s} title={s === 'Reserved' ? 'Not paid yet' : 'Paid in full'} onClick={() => setStatus(s)}>{s}</button>)}
              </div>
              <DateInput required aria-label="Sale date" value={date} onChange={setDate} />
            </div>
            <textarea rows={1} aria-label="Notes" placeholder="Notes (optional)" value={comments} onChange={(e) => setComments(e.target.value)} />
          </div>
          <div className="cart-body">
            {saved && (
              <p className="success" role="status">
                Sale saved as {saved}. <button type="button" onClick={() => void print(saved)}>Print receipt</button>
              </p>
            )}
            {last && saved && <InvoiceFiles invoice={last} />}
            {!cart.length && (
              <div className="cart-empty">
                <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 4h2.5l2 11h10l2-8H6.5M9 20h.01M17 20h.01" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <strong>The cart is empty</strong>
                <small className="muted">Tap an item to add it.</small>
              </div>
            )}
            {cart.length > 0 && (
              <ul className="cart-lines">
                {cart.map((line, index) => {
                  const item = items.find((i) => i.sku === line.sku);
                  return <CartLine key={line.sku} line={line} photo={item?.photos[0]} stock={item?.stock} showCost={showCost} onChange={(next) => setCart(cart.map((l, i) => (i === index ? next : l)))} onRemove={() => removeLine(line, index)} />;
                })}
              </ul>
            )}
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
          </div>
          <div className="cart-foot">
            {totals.discount > 0 && (
              <dl>
                <dt>Subtotal</dt><dd>{amount(totals.subtotal)}</dd>
                <dt>Discount</dt><dd>−{amount(totals.discount)}</dd>
              </dl>
            )}
            <div className="cart-total"><span>Total</span><strong>{amount(totals.total)}</strong></div>
            {showCost && cart.length > 0 && (
              <dl className="cart-stats">
                <div><dt>{cart.some((l) => l.isConsigned) ? 'Cost and consignor shares' : 'Cost'}</dt><dd>{amount(earned.cost)}</dd></div>
                <div><dt>Profit (total − cost)</dt><dd className={earned.profit < 0 ? 'loss' : 'gain'}>{amount(earned.profit)}</dd></div>
              </dl>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <button className="accent cart-save" disabled={busy || !cart.length || !data}>{busy ? 'Saving…' : 'Save sale'}</button>
          </div>
        </form>
        <section className="stack">
          <form className="filters pos-search" onSubmit={search}>
            <select aria-label="Items to show" value={size} onChange={(e) => { const next = Number(e.target.value); setSize(next); setLimit(next); writeDevice('posSize', next); }}>
              {PAGE_SIZES.map((n) => <option key={n} value={n}>Show {n}</option>)}
            </select>
            {flags.postable && <LayoutSwitch table={asTable} onChange={(next) => { setAsTable(next); writeDevice('posLayout', next ? 'table' : 'cards'); }} />}
            {flags.itempicker && (
              <button type="button" className="with-icon" disabled={!data} onClick={() => setPicking(true)}>
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z" /></svg>
                View all items
              </button>
            )}
            <SearchBox label="Search or scan an item" autoFocus value={query} onChange={(text) => { setQuery(text); setLimit(size); setError(''); }} />
          </form>
          {!data && !loadError && <p className="muted">Loading items…</p>}
          {data && !shown.length && <p className="muted">No items in stock match.</p>}
          {table && shown.length > 0 && <ItemRows items={shown} showCost={showCost} onAdd={add} />}
          {!table && <ul className="products">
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
          </ul>}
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
        <div key={removed.id} className="toast undo" role="status" style={{ animationDuration: `${UNDO_MS}ms` }}>
          <span>{removed.text}</span>
          <button type="button" className="primary" onClick={() => { removed.undo(); setRemoved(null); }}>Undo</button>
        </div>
      )}
      {picking && <ItemPicker items={items} showCost={showCost} onClose={() => setPicking(false)} onPick={(item) => { add(item); setPicking(false); }} onPickMany={(picked) => { addSeveral(picked); setPicking(false); }} />}
      {receipt && <Print onDone={donePrinting}><Receipt {...receipt} /></Print>}
    </>
  );
}
