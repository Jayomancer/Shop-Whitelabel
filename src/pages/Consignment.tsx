import { useCallback, useState, type FormEvent } from 'react';
import shop from '@shop';
import { consignRows, consignSummary, inReport, owedFor, reportCsv, type ConsignRow, type TermType } from '../core/consign';
import { matches } from '../core/format';
import { listSales } from '../data/api';
import { resetSettlement, saveConsignorDefaults, saveSettlement } from '../data/consign';
import { loadConsignment } from '../data/finance';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { downloadCsv } from '../ui/download';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';

async function load() {
  const [sales, consignment] = await Promise.all([listSales(), loadConsignment()]);
  const rows = consignRows(sales, consignment);
  const consignors = [...new Set([...consignment.items.map((i) => i.supplierName.trim()).filter(Boolean), ...rows.map((r) => r.consignor)])].sort();
  return { rows, consignors, consignment };
}

const day = (value: string) => new Date(value).toLocaleDateString(shop.locale);
const SHOW = { unpaid: 'Not yet remitted', remitted: 'Remitted', all: 'All' } as const;

export function Consignment() {
  const { data, error, reload } = useLoad(load);
  const { busy, message, run, clear } = useAction();
  const [consignor, setConsignor] = useState('');
  const [show, setShow] = useState<keyof typeof SHOW>('unpaid');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);
  const [open, setOpen] = useState<{ row: ConsignRow; type: TermType; value: number } | null>(null);
  const [usual, setUsual] = useState<Record<string, string> | null>(null);
  const [printing, setPrinting] = useState(false);
  const donePrinting = useCallback(() => setPrinting(false), []);

  const period = inReport(data?.rows ?? [], consignor, from, to);
  const totals = consignSummary(period);
  const shown = period.filter((r) => (show === 'all' || r.remitted === (show === 'remitted')) && matches(query, r.sale.itemName, r.sale.sku, r.sale.invoiceNo));
  const title = `${consignor || 'All consignors'} consignment report`;

  async function after(ok: boolean, close: () => void) {
    if (ok) close();
    await reload();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const { row, type, value } = open!;
    await after(await run(() => saveSettlement(row, type, value, row.remitted), 'Terms saved.'), () => setOpen(null));
  }

  async function remit(row: ConsignRow) {
    await run(() => saveSettlement(row, row.type, row.value, !row.remitted), row.remitted ? 'Marked as not remitted.' : 'Marked as remitted.');
    await reload();
  }

  async function saveUsual(e: FormEvent) {
    e.preventDefault();
    // Blank removes a consignor's usual share. Names not listed here are kept.
    const next = { ...data!.consignment.defaults };
    for (const [name, value] of Object.entries(usual!)) {
      if (value.trim() === '') delete next[name];
      else next[name] = Math.min(100, Math.max(0, Number(value) || 0));
    }
    await after(await run(() => saveConsignorDefaults(next), 'Usual shares saved.'), () => setUsual(null));
  }

  return (
    <>
      <Banner title="Consignment">What you owe the people whose items you sell.</Banner>
      <Status message={open || usual ? null : message} error={error} loading={!data} onRetry={reload} />
      {data && (
        <>
          <div className="filters">
            <label>
              Consignor
              <select value={consignor} onChange={(e) => setConsignor(e.target.value)}>
                <option value="">All consignors</option>
                {data.consignors.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
          <div className="grid">
            <Stat label="To remit now" value={amount(totals.toRemit)} note="Paid sales, not yet remitted" />
            <Stat label="Remitted" value={amount(totals.remitted)} />
            <Stat label="Waiting for payment" value={amount(totals.pending)} note="Buyer has not paid yet" />
            <Stat label="Your share" value={amount(totals.shopShare)} note="All sales shown" />
          </div>
          <div className="row">
            <button disabled={!period.length} onClick={() => downloadCsv(title, reportCsv(period))}>Download report</button>
            <button disabled={!period.length} onClick={() => setPrinting(true)}>Print report</button>
            <button disabled={!data.consignors.length} onClick={() => setUsual(Object.fromEntries(data.consignors.map((c) => [c, String(data.consignment.defaults[c] ?? '')])))}>Usual shares</button>
          </div>
          <div className="filters">
            <input type="search" aria-label="Search consigned sales" placeholder="Search item or invoice" value={query} onChange={(e) => setQuery(e.target.value)} />
            <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as keyof typeof SHOW)}>
              {Object.entries(SHOW).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          {!shown.length && <p className="muted">{data.rows.length ? 'Nothing here for these filters.' : 'No consigned items have been sold yet.'}</p>}
          <ul className="stack">
            {shown.slice(0, limit).map((r) => (
              <li className="card invoice" key={r.sale.id}>
                <div>
                  <strong>{r.sale.quantity} × {r.sale.itemName}</strong>
                  <small className="muted">{r.consignor}, {r.sale.invoiceNo}, {day(r.sale.date)}</small>
                  <small>Sold for {amount(r.price)}, {r.type === 'percentage' ? `${r.value}% share` : 'fixed amount'}{r.saved && ' (saved terms)'}</small>
                </div>
                <span className={r.paid ? 'tag ready' : 'tag'}>{r.paid ? (r.remitted ? 'Remitted' : 'To remit') : r.sale.status}</span>
                <span className="price">{amount(r.owed)}</span>
                <button disabled={busy} onClick={() => setOpen({ row: r, type: r.type, value: r.value })}>Terms</button>
                {r.paid && <button disabled={busy} onClick={() => void remit(r)}>{r.remitted ? 'Undo remit' : 'Mark remitted'}</button>}
              </li>
            ))}
          </ul>
          {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more</button>}
        </>
      )}
      {open && (
        <Dialog title={`Terms for ${open.row.sale.itemName}`} onClose={() => { clear(); setOpen(null); }}>
          <form className="stack" onSubmit={submit}>
            <div className="fields">
              <label>
                Consignor gets
                <select value={open.type} onChange={(e) => setOpen({ ...open, type: e.target.value as TermType, value: 0 })}>
                  <option value="percentage">A percent of the sale</option>
                  <option value="amount">A fixed amount</option>
                </select>
              </label>
              <label>{open.type === 'percentage' ? 'Percent' : 'Amount'}<input type="number" required min="0" step="0.01" max={open.type === 'percentage' ? 100 : open.row.price} value={Number.isNaN(open.value) ? '' : open.value} onChange={(e) => setOpen({ ...open, value: e.target.valueAsNumber })} /></label>
            </div>
            <dl>
              <dt>Sale price</dt><dd>{amount(open.row.price)}</dd>
              <dt>Consignor gets</dt><dd>{amount(owedFor(open.row.price, open.type, open.value))}</dd>
              <dt>You keep</dt><dd>{amount(open.row.price - owedFor(open.row.price, open.type, open.value))}</dd>
            </dl>
            <Status message={message?.bad ? message : null} />
            <div className="actions">
              {open.row.saved && <button type="button" disabled={busy} onClick={() => void run(() => resetSettlement(open.row), 'Terms reset.').then((ok) => after(ok, () => setOpen(null)))}>Reset</button>}
              <button className="primary" disabled={busy}>Save terms</button>
            </div>
          </form>
        </Dialog>
      )}
      {usual && (
        <Dialog title="Usual shares" onClose={() => { clear(); setUsual(null); }}>
          <form className="stack" onSubmit={saveUsual}>
            <p className="muted">The percent each consignor normally gets. It is used for sales with no terms or cost recorded.</p>
            {Object.keys(usual).map((name) => (
              <label key={name}>{name}<input type="number" min="0" max="100" step="0.01" value={usual[name]} onChange={(e) => setUsual({ ...usual, [name]: e.target.value })} /></label>
            ))}
            <Status message={message?.bad ? message : null} />
            <button className="primary" disabled={busy}>Save</button>
          </form>
        </Dialog>
      )}
      {printing && (
        <Print onDone={donePrinting}>
          <h1>{shop.name}: {title}</h1>
          <p>{from || 'Start'} to {to || 'today'}</p>
          <table>
            <tbody>
              {reportCsv(period).map((row, i) => <tr key={i}>{row.map((cell, j) => (i ? <td key={j}>{cell}</td> : <th key={j}>{cell}</th>))}</tr>)}
            </tbody>
          </table>
          <p>Total owed {amount(totals.owed)}, your share {amount(totals.shopShare)}, owed on paid sales {amount(totals.paidOwed)}, still to remit {amount(totals.toRemit)}</p>
        </Print>
      )}
    </>
  );
}
