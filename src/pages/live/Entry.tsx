import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { cartProfit, lineFor, lineProfit } from '../../core/cart';
import type { Item } from '../../core/items';
import { addClaim, batchPayload, batchProblem, claimGroups, claimed, isBlankRow, liveRow, newMiners, priceCustomer, rowTotal, sameCustomer, sessionTotal, stillFree, usualPrices, usualTotal, type LiveRow } from '../../core/live';
import { today, toStoredDate, type Line, type SaleRow } from '../../core/sales';
import { listItems } from '../../data/api';
import { recordBatch } from '../../data/live';
import { useApp } from '../../ui/app-context';
import { DateInput } from '../../ui/DateInput';
import { MenuIcon } from '../../ui/MenuIcon';
import { amount } from '../../ui/money';
import { NamePicker } from '../../ui/NamePicker';
import { useAction } from '../../ui/use-action';
import { useNarrow } from '../../ui/use-narrow';
import { BundleDialog } from '../BundleDialog';
import { Shelf } from '../pos/Shelf';
import { ClaimLine } from './ClaimLine';
import { CustomerBox } from './CustomerBox';
import { CustomerList } from './CustomerList';
import { CustomerPrice } from './CustomerPrice';
import { useCustomerMarks } from './customer-marks';
import { CustomItem } from './CustomItem';

/** What is being typed survives switching tabs or refreshing. Cleared on sign out. */
export const LIVE_KEYS = { rows: 'live-batch', who: 'live-who' };
/** How long the Undo message stays. */
const UNDO_MS = 3000;

function saved<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(sessionStorage.getItem(key) ?? 'null') as T | null) ?? fallback;
  } catch {
    return fallback;
  }
}
function keep(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing: kept in memory only */
  }
}
function savedRows(): LiveRow[] {
  const value = saved<unknown>(LIVE_KEYS.rows, []);
  return Array.isArray(value) ? (value as LiveRow[]).map((r) => ({ ...r, price: r.price ?? NaN })).filter((r) => !isBlankRow(r)) : [];
}

/** The claim list beside the items, laid out like the point of sale. */
const NAME_PROBLEM = 'Choose who is claiming first.';

export function Entry({ items, customers, sales, count, ready, failed, reload }: {
  items: Item[];
  customers: string[];
  sales: SaleRow[];
  count: (name: string) => string;
  ready: boolean;
  failed: boolean;
  reload: () => Promise<void>;
}) {
  const { flags, role } = useApp();
  const showCost = flags.poscost && role !== 'cashier';
  const [rows, setRows] = useState(savedRows);
  const [customer, setCustomer] = useState(() => saved(LIVE_KEYS.who, { customer: '', code: '' }).customer);
  const [code, setCode] = useState(() => saved(LIVE_KEYS.who, { customer: '', code: '' }).code);
  const [date, setDate] = useState(today);
  const { busy, message, run } = useAction();
  const [problem, setProblem] = useState('');
  const [nudge, setNudge] = useState(0);
  const nameMissing = problem === NAME_PROBLEM;
  const [invoices, setInvoices] = useState<string[]>([]);
  const [adding, setAdding] = useState<'bundle' | 'custom' | null>(null);
  const [removed, setRemoved] = useState<{ id: number; text: string; undo: () => void } | null>(null);
  const narrow = useNarrow();

  useEffect(() => {
    keep(LIVE_KEYS.rows, rows);
  }, [rows]);
  useEffect(() => {
    keep(LIVE_KEYS.who, { customer, code });
  }, [customer, code]);
  useEffect(() => {
    if (!removed) return;
    const timer = window.setTimeout(() => setRemoved(null), UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [removed]);

  const groups = claimGroups(rows);
  const total = rows.reduce((sum, r) => sum + rowTotal(r), 0);
  const free = stillFree(items, rows);
  const who = sameCustomer(rows, customer);
  const mark = useCustomerMarks(groups.map((g) => g.customer));
  const active = groups.find((g) => g.customer === who);
  // A second miner can be a saved customer or anyone already in this batch.
  const minerNames = [...customers, ...newMiners(rows.map((r) => ({ secondMiner: r.customer })), customers)];

  // True while a name is being picked, so the name box stays open while typing.
  const [choosing, setChoosing] = useState(false);

  function choose(name: string) {
    setCustomer(name);
    setChoosing(false);
    setProblem('');
  }
  function newCustomer() {
    setCustomer('');
    setChoosing(true);
    setProblem('');
  }
  const typing = choosing || !who;
  useEffect(() => {
    if (choosing && !customer) document.querySelector<HTMLInputElement>('.claim-pick input')?.focus();
  }, [choosing, customer]);

  /** What a claim costs the shop, worked out the same way as in the point of sale. */
  function asLine(row: LiveRow): Line | null {
    const item = items.find((i) => i.sku === row.sku);
    return item ? { ...lineFor(item), quantity: 1, unitPrice: row.price || 0, discountType: row.discountType, discountValue: row.discountValue || 0 } : null;
  }
  const earned = showCost ? cartProfit(rows.flatMap((r) => asLine(r) ?? [])) : null;

  /** A claim needs a name first. */
  function named(): boolean {
    if (who) return true;
    setProblem(NAME_PROBLEM);
    setNudge((n) => n + 1);
    const box = document.querySelector<HTMLInputElement>('.claim-pick input');
    box?.focus();
    box?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return false;
  }

  function add(picked: Item[]) {
    if (!named()) return;
    setChoosing(false);
    let next = rows;
    const problems: string[] = [];
    for (const item of picked) {
      const result = addClaim(next, items.find((i) => i.sku === item.sku) ?? item, { customer, liveCode: code.trim() });
      next = result.rows;
      if (result.problem) problems.push(result.problem);
    }
    setRows(next);
    setProblem(problems.join(' '));
    setInvoices([]);
  }

  /** The code at the top also moves the claims that were using the previous one. */
  function changeCode(next: string) {
    setRows((all) => all.map((r) => (r.liveCode === code.trim() ? { ...r, liveCode: next.trim() } : r)));
    setCode(next);
  }

  function remove(row: LiveRow, index: number) {
    setRows((now) => now.filter((r) => r !== row));
    setRemoved({ id: Date.now(), text: `Removed ${row.itemName}`, undo: () => setRows((now) => [...now.slice(0, index), row, ...now.slice(index)]) });
    setProblem('');
  }

  function clearAll() {
    const was = rows;
    setRows([]);
    setCustomer('');
    setChoosing(false);
    setInvoices([]);
    setProblem('');
    setRemoved({ id: Date.now(), text: 'Cleared the batch', undo: () => { setRows((now) => [...was, ...now]); setCustomer((now) => now || customer); } });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setInvoices([]);
    setProblem('');
    await run(async () => {
      // Check against fresh stock; the database checks again while saving.
      const fresh = await listItems();
      const wrong = batchProblem(rows, fresh);
      if (wrong) throw new Error(wrong);
      // A known second miner keeps the saved spelling; a new one joins the customer list.
      const named = rows.map((r) => ({ ...r, secondMiner: minerNames.find((n) => n.trim().toLowerCase() === r.secondMiner.trim().toLowerCase()) ?? r.secondMiner }));
      const done = await recordBatch(batchPayload(named, fresh), toStoredDate(date), newMiners(named, minerNames));
      setInvoices(done);
      setRows([]);
      setCustomer('');
      setRemoved(null);
      await reload();
    }, 'Live sales saved.');
  }

  // On small screens the claim list is below the items, so the name is chosen above them.
  const picker = (
    <div className={nameMissing ? 'claim-pick invalid' : 'claim-pick'}>
      {problem && (
        <p key={nudge} className={nameMissing ? 'claim-warning' : 'error'} role="alert">
          {nameMissing ? <><strong>Name needed.</strong> Type a name or pick a customer below first, then tap the item.</> : problem}
        </p>
      )}
      {groups.length > 0 && <CustomerList groups={groups} chosen={who} mark={mark} onChoose={choose} onNew={newCustomer} />}
      {typing && <NamePicker label="Who is claiming" hideLabel options={customers} note={count} value={customer} onChange={(name) => { setCustomer(name); setChoosing(true); setProblem(''); }} />}
      {/* On small screens the claims are far below, so the chosen name is repeated here. */}
      {narrow && who && (
        <div className={`who-now ${mark(who).tone}`}>
          <span className="who-number" aria-hidden="true">{mark(who).number}</span>
          <span className="who-name" role="status">
            <small>Items you tap go to</small>
            <strong>{who}</strong>
          </span>
          {active && <small>{active.lines.length} {active.lines.length === 1 ? 'item' : 'items'}, {amount(active.total)}</small>}
        </div>
      )}
    </div>
  );

  return (
    <>
      <div className="pos">
        <form id="cart" className="card" onSubmit={submit}>
          <div className="cart-head">
            <h2>Live batch</h2>
            {rows.length > 0 && <span className="count">{rows.length} {rows.length === 1 ? 'claim' : 'claims'}</span>}
            {rows.length > 0 && <button type="button" onClick={clearAll}>Clear all</button>}
          </div>
          <div className="cart-top">
            {!narrow && picker}
            <div className="cart-pay">
              <button type="button" className="with-icon bundle-button" disabled={!ready} title="Sell several items for one price" onClick={() => setAdding('bundle')}><MenuIcon name="/inventory" />Bundle</button>
              <DateInput required aria-label="Live date" value={date} onChange={setDate} />
            </div>
            <input maxLength={40} aria-label="Live code" placeholder="Live code" value={code} onChange={(e) => changeCode(e.target.value)} />
          </div>
          <div className="cart-body">
            {invoices.length > 0 && <p className="success" role="status">Saved as reserved: {invoices.join(', ')}. {flags.sales && <>Mark them paid in <Link to="/sales?type=live">Sales</Link>.</>}</p>}
            {!rows.length && !who && (
              <div className="cart-empty">
                <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M12 12h.01M8.5 15.5a5 5 0 010-7M15.5 8.5a5 5 0 010 7M5.5 18.5a9 9 0 010-13M18.5 5.5a9 9 0 010 13" strokeLinecap="round" /></svg>
                <strong>No claims yet</strong>
                <small className="muted">Choose a customer, then tap what they claimed.</small>
              </div>
            )}
            {who && (
              <CustomerBox name={who} mark={mark(who)} count={active?.lines.length ?? 0} total={active?.total ?? 0}>
                {flags.liveprice && active && (
                  <CustomerPrice key={who} name={who} total={active.total} usual={usualTotal(rows, who)} onPrice={(price) => setRows((all) => priceCustomer(all, who, price))} onUsual={() => setRows((all) => usualPrices(all, who))} />
                )}
                <ul className="cart-lines">
                  {active?.lines.map(({ row, index }) => {
                    const line = showCost ? asLine(row) : null;
                    return (
                      <ClaimLine
                        key={`${index}-${row.sku}-${row.itemName}`}
                        row={row}
                        batchCode={code.trim()}
                        names={minerNames}
                        count={count}
                        photo={items.find((i) => i.sku === row.sku)?.photos[0]}
                        cost={line ? lineProfit(line) ?? undefined : undefined}
                        onChange={(patch) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...patch } : r)))}
                        onRemove={() => remove(row, index)}
                      />
                    );
                  })}
                </ul>
              </CustomerBox>
            )}
            {!who && rows.length > 0 && <p className="muted">Tap a name above to see their items, or start a new customer.</p>}
          </div>
          <div className="cart-foot">
            <div className="cart-total"><span>This batch</span><strong>{amount(total)}</strong></div>
            <dl className="cart-stats">
              <div><dt title="Saved sales with this code plus this batch">{code.trim() ? `Live ${code.trim()} total` : 'Add a live code for a session total'}</dt>{code.trim() && <dd>{amount(sessionTotal(sales, rows, code))}</dd>}</div>
              {earned && rows.length > 0 && <div><dt title="On items from your stock">Profit</dt><dd className={earned.profit < 0 ? 'loss' : 'gain'}>{amount(earned.profit)}</dd></div>}
            </dl>
            {message?.bad && <p className="error" role="alert">{message.text}</p>}
            <button className="accent cart-save" disabled={busy || !rows.length || !ready}>{busy ? 'Saving…' : groups.length > 1 ? `Save live sales (${groups.length} customers)` : 'Save live sales'}</button>
          </div>
        </form>
        <Shelf
          items={free}
          ready={ready}
          failed={failed}
          showCost={showCost}
          onAdd={(item) => add([item])}
          onAddMany={add}
          onProblem={setProblem}
          above={narrow && picker}
          tools={<button type="button" className="with-icon" onClick={() => named() && setAdding('custom')}><MenuIcon name="plus" />Other item</button>}
        >
          {rows.length > 0 && (
            <button type="button" className="primary cart-jump" onClick={() => document.getElementById('cart')?.scrollIntoView()}>
              View claims ({rows.length}), {amount(total)}
            </button>
          )}
        </Shelf>
      </div>
      {removed && (
        <div key={removed.id} className="toast undo" role="status" style={{ animationDuration: `${UNDO_MS}ms` }}>
          <span>{removed.text}</span>
          <button type="button" className="primary" onClick={() => { removed.undo(); setRemoved(null); }}>Undo</button>
        </div>
      )}
      {adding === 'bundle' && (
        <BundleDialog
          count={count}
          items={free.filter((i) => i.stock > 0 && !claimed(rows, i.sku))}
          customers={customers}
          customer={customer}
          liveCode={code.trim()}
          onClose={() => setAdding(null)}
          onAdd={(added) => {
            setRows([...rows, ...added]);
            setCustomer(added[0]?.customer ?? customer);
            setProblem('');
            setAdding(null);
          }}
        />
      )}
      {adding === 'custom' && (
        <CustomItem
          customer={who}
          onClose={() => setAdding(null)}
          onAdd={(itemName, price) => {
            setRows([...rows, { ...liveRow(code.trim()), customer: who, itemName, price, listPrice: price }]);
            setProblem('');
            setAdding(null);
          }}
        />
      )}
    </>
  );
}
