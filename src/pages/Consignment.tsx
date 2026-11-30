import { useCallback, useState, type FormEvent } from 'react';
import { CONSIGN_VIEWS, consignRows, consignSummary, inReport, inView, owedFor, payees, statementRows, type ConsignRow, type ConsignView, type TermType } from '../core/consign';
import { showDate } from '../core/dates';
import { errorText, matches } from '../core/format';
import { groupInvoices, today, type Invoice } from '../core/sales';
import { toXlsx } from '../core/xlsx';
import { listSales } from '../data/api';
import { resetSettlement, saveConsignorDefaults, saveSettlement } from '../data/consign';
import { loadConsignment } from '../data/finance';
import { loadReceiptInfo, type ReceiptInfo } from '../data/settings';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { DateInput } from '../ui/DateInput';
import { Dialog } from '../ui/Dialog';
import { downloadFile } from '../ui/download';
import { MenuIcon } from '../ui/MenuIcon';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Receipt } from '../ui/Receipt';
import { SearchBox } from '../ui/SearchBox';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { SaleTable } from './consignment/SaleTable';
import { Statement } from './consignment/Statement';
import { InvoiceView } from './sales/InvoiceView';

async function load() {
  const [sales, consignment] = await Promise.all([listSales(), loadConsignment()]);
  const rows = consignRows(sales, consignment);
  const consignors = [...new Set([...consignment.items.map((i) => i.supplierName.trim()).filter(Boolean), ...rows.map((r) => r.consignor)])].sort();
  return { rows, consignors, consignment, invoices: groupInvoices(sales) };
}

const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const sales = (n: number) => `${n} ${n === 1 ? 'sale' : 'sales'}`;

export function Consignment() {
  const { flags } = useApp();
  const { data, error, reload } = useLoad(load);
  const { busy, message, run, clear } = useAction();
  const [consignor, setConsignor] = useState('');
  const [show, setShow] = useState<ConsignView>('due');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(50);
  const [open, setOpen] = useState<{ row: ConsignRow; type: TermType; value: number } | null>(null);
  const [usual, setUsual] = useState<Record<string, string> | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  /** What is on the printer: the consignor report or one invoice. */
  const [printing, setPrinting] = useState<'report' | { invoice: Invoice; info: ReceiptInfo | null } | null>(null);
  const [printProblem, setPrintProblem] = useState('');
  const donePrinting = useCallback(() => setPrinting(null), []);

  const inDates = inReport(data?.rows ?? [], '', from, to);
  const period = inReport(inDates, consignor, '', '');
  const totals = consignSummary(period);
  const found = period.filter((r) => matches(query, r.sale.itemName, r.sale.sku, r.sale.invoiceNo, r.consignor, r.sale.customerName));
  const shown = found.filter((r) => inView(show, r));
  const waitingFor = payees(inDates);
  const due = period.filter((r) => inView('due', r));
  const dates = from || to ? `${from ? showDate(from) : 'Start'} to ${showDate(to || today())}` : 'All dates';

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

  async function remitAll() {
    if (!window.confirm(`Mark ${sales(due.length)} as remitted to ${consignor}, ${amount(totals.toRemit)} in total? Do this after you have paid them.`)) return;
    await run(async () => {
      // One at a time, so a failure says how far it got.
      for (const [done, row] of due.entries()) {
        try {
          await saveSettlement(row, row.type, row.value, true);
        } catch (e) {
          throw new Error(`${done} of ${due.length} saved, then: ${errorText(e)}`);
        }
      }
    }, `${sales(due.length)} marked as remitted to ${consignor}.`);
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

  function excel() {
    const name = `Consignor report ${consignor || 'all consignors'} ${dates === 'All dates' ? 'all time' : `${from || 'start'} to ${to || today()}`}`;
    downloadFile(`${name.replace(/[\\/:*?"<>|]/g, ' ')}.xlsx`, new Blob([toXlsx([{ name: 'Consignor report', rows: statementRows(period, !consignor) }])], { type: EXCEL }));
  }

  function printInvoice(chosen: Invoice) {
    setPrintProblem('');
    void loadReceiptInfo(chosen.customerName).then((info) => setPrinting({ invoice: chosen, info }), (e) => setPrintProblem(errorText(e)));
  }

  return (
    <>
      <Banner
        title="Consignment"
        actions={
          <>
            <button type="button" className="button with-icon" disabled={!period.length} onClick={excel}><MenuIcon name="download" />Excel</button>
            <button type="button" className="button" disabled={!period.length} onClick={() => setPrinting('report')}>Print or PDF</button>
            <button type="button" className="button" disabled={!data?.consignors.length} onClick={() => setUsual(Object.fromEntries(data!.consignors.map((c) => [c, String(data!.consignment.defaults[c] ?? '')])))}>Usual shares</button>
          </>
        }
      >
        What you owe the people whose items you sell.
      </Banner>
      <Status message={open || usual ? null : message} error={error || printProblem} loading={!data} onRetry={error ? reload : undefined} />
      {data && (
        <>
          <div className="filters con-bar">
            <SearchBox label="Search consigned sales" placeholder="Search item, invoice, consignor or buyer" value={query} onChange={(text) => { setQuery(text); setLimit(50); }} />
            <select aria-label="Consignor" value={consignor} onChange={(e) => { setConsignor(e.target.value); setLimit(50); }}>
              <option value="">All consignors</option>
              {data.consignors.map((c) => <option key={c}>{c}</option>)}
            </select>
            <span className="con-dates">
              <span className="muted">Dates</span>
              <DateInput aria-label="From" value={from} onChange={setFrom} />
              <span className="muted">to</span>
              <DateInput aria-label="To" value={to} onChange={setTo} />
              {(from || to) && <button type="button" onClick={() => { setFrom(''); setTo(''); }}>Clear</button>}
            </span>
          </div>
          <div className="grid stats compact-stats">
            <Stat label="To remit now" value={amount(totals.toRemit)} note={sales(due.length)} />
            <Stat label="Remitted" value={amount(totals.remitted)} note={sales(period.filter((r) => inView('remitted', r)).length)} />
            <Stat label="Waiting for payment" value={amount(totals.pending)} note="Buyer has not paid yet" />
            <Stat label="Your share" value={amount(totals.shopShare)} note="All sales, paid or not" />
          </div>
          {waitingFor.length > 0 && (
            <div className="payees" role="group" aria-label="Consignors with money waiting">
              {waitingFor.map((p) => (
                <button type="button" key={p.name} aria-pressed={consignor === p.name} onClick={() => { setConsignor(consignor === p.name ? '' : p.name); setLimit(50); }}>
                  <strong>{p.name}</strong>
                  <span className={p.due > 0 ? 'price' : 'muted'}>{amount(p.due)}</span>
                  <small className="muted">{p.dueCount ? `${sales(p.dueCount)} to remit` : 'Nothing to remit yet'}{p.waiting > 0 && `, ${amount(p.waiting)} waiting`}</small>
                </button>
              ))}
            </div>
          )}
          <div className="row">
            <div className="status-chips" role="group" aria-label="Status">
              {(Object.keys(CONSIGN_VIEWS) as ConsignView[]).map((v) => (
                <button type="button" key={v} aria-pressed={show === v} onClick={() => { setShow(v); setLimit(50); }}>
                  {CONSIGN_VIEWS[v]}
                  <span>{found.filter((r) => inView(v, r)).length}</span>
                </button>
              ))}
            </div>
            {flags.bulkremit && consignor && due.length > 1 && (
              <button type="button" className="primary" disabled={busy} onClick={() => void remitAll()}>Mark all {due.length} remitted ({amount(totals.toRemit)})</button>
            )}
          </div>
          {!shown.length && (
            <div className="card sales-none">
              <strong>{!data.rows.length ? 'No consigned items have been sold yet.' : show === 'due' && !query ? 'Nothing to remit.' : 'Nothing here for these filters.'}</strong>
              {show !== 'all' && found.length > 0 && <button type="button" onClick={() => setShow('all')}>Show all {sales(found.length)}</button>}
            </div>
          )}
          {shown.length > 0 && (
            <SaleTable
              rows={shown.slice(0, limit)}
              busy={busy}
              onInvoice={(no) => setInvoice(data.invoices.find((i) => i.invoiceNo === no) ?? null)}
              onTerms={(r) => setOpen({ row: r, type: r.type, value: r.value })}
              onRemit={(r) => void remit(r)}
            />
          )}
          {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more ({shown.length - limit} left)</button>}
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
      {invoice && (
        <InvoiceView
          invoice={invoice}
          onClose={() => setInvoice(null)}
          onPrint={() => {
            printInvoice(invoice);
            setInvoice(null);
          }}
        />
      )}
      {printing && (
        <Print onDone={donePrinting}>
          {printing === 'report' ? <Statement name={consignor} period={dates} rows={period} /> : <Receipt {...printing} />}
        </Print>
      )}
    </>
  );
}
