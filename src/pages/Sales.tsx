import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { salesRows } from '../core/exports';
import { consignRows, type ConsignRow } from '../core/consign';
import { errorText } from '../core/format';
import { groupInvoices, today, type Invoice, type SaleStatus } from '../core/sales';
import { findSales, hasStatus, liveCodes, periodDays, SALE_PERIODS, SALE_SOURCES, salesSummary, STATUS_FILTERS, type SalePeriod, type SaleSource } from '../core/sales-view';
import { listItems, listSales, setSaleStatus } from '../data/api';
import { saveSettlement } from '../data/consign';
import { loadConsignment } from '../data/finance';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { MenuIcon } from '../ui/MenuIcon';
import { downloadCsv } from '../ui/download';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Receipt } from '../ui/Receipt';
import { loadReceiptInfo, type ReceiptInfo } from '../data/settings';
import { useLoad } from '../ui/use-load';
import { InvoiceDialog } from './InvoiceDialog';
import { DateInput } from '../ui/DateInput';
import { SearchBox } from '../ui/SearchBox';
import { Stat } from '../ui/Status';
import { InvoiceView } from './sales/InvoiceView';
import { SaleList } from './sales/SaleList';

export function Sales() {
  const { flags, role } = useApp();
  // Only managers who handle consignment see what is owed to consignors.
  const handles = flags.consignment && role !== 'cashier';
  const loadSales = useCallback(async () => {
    const [rows, items, consignment] = await Promise.all([listSales(), listItems(), handles ? loadConsignment() : null]);
    return { invoices: groupInvoices(rows), items, consigned: consignment ? new Map(consignRows(rows, consignment).map((r) => [r.sale.id, r])) : undefined };
  }, [handles]);
  const { data, error: loadError, reload } = useLoad(loadSales);
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const wanted = params.get('type') ?? '';
  const source: SaleSource = Object.hasOwn(SALE_SOURCES, wanted) ? (wanted as SaleSource) : 'all';
  const setParam = (key: string, value: string) => {
    setParams((now) => {
      const next = new URLSearchParams(now);
      if (value) next.set(key, value);
      else next.delete(key);
      return next;
    }, { replace: true });
    setLimit(50);
  };
  const [query, setQuery] = useState('');
  // A link to unpaid sales means all of them, however old.
  const [period, setPeriod] = useState<SalePeriod>(() => (status ? 'all' : 'month'));
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [code, setCode] = useState('');
  const [limit, setLimit] = useState(50);
  const [selected, setSelected] = useState<Invoice | null>(null);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [receipt, setReceipt] = useState<{ invoice: Invoice; info: ReceiptInfo | null } | null>(null);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const donePrinting = useCallback(() => setReceipt(null), []);

  const all = data?.invoices ?? [];
  const search = { source, ...periodDays(period, today(), custom), query };
  const inPeriod = findSales(all, { ...search, code: '' });
  const codes = source === 'live' ? liveCodes(inPeriod) : [];
  const chosen = codes.includes(code) ? code : '';
  const found = chosen ? findSales(inPeriod, { ...search, code: chosen }) : inPeriod;
  const shown = found.filter((i) => hasStatus(i, status));
  const sum = salesSummary(found);
  const many = (n: number) => `${n} ${n === 1 ? 'invoice' : 'invoices'}`;
  const hasLive = flags.live || all.some((i) => i.rows.some((r) => r.txMode === 'Live'));

  async function refresh() {
    setRefreshing(true);
    setMessage(null);
    await reload();
    setRefreshing(false);
  }

  async function change(invoice: Invoice, next: SaleStatus) {
    if (next === 'Voided' && !window.confirm(`Void ${invoice.invoiceNo}? Its items go back into stock and any linked online order is cancelled. This cannot be undone.`)) return;
    setBusy(invoice.invoiceNo);
    try {
      await setSaleStatus(invoice.invoiceNo, next);
      setMessage({ text: `${invoice.invoiceNo} is now ${next}.`, bad: false });
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
    await reload();
    setBusy('');
  }

  async function remit(row: ConsignRow) {
    setBusy(row.sale.invoiceNo);
    try {
      await saveSettlement(row, row.type, row.value, !row.remitted);
      setMessage({ text: `${row.sale.itemName} is ${row.remitted ? 'no longer marked as remitted' : `marked as remitted to ${row.consignor}`}.`, bad: false });
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
    await reload();
    setBusy('');
  }

  function print(invoice: Invoice) {
    void loadReceiptInfo(invoice.customerName).then((info) => setReceipt({ invoice, info }), (e) => setMessage({ text: errorText(e), bad: true }));
  }

  return (
    <>
      <Banner
        title="Sales"
        actions={
          <>
            <button type="button" className="button" disabled={busy !== '' || refreshing} onClick={() => void refresh()}>{refreshing ? 'Refreshing…' : 'Refresh'}</button>
            {flags.exports && <button type="button" className="button with-icon" disabled={!shown.length} onClick={() => downloadCsv('sales', salesRows(shown, role !== 'cashier'))}><MenuIcon name="download" />Download</button>}
          </>
        }
      >
        Every invoice from the point of sale, live selling and online orders.
      </Banner>
      <div className="filters sales-bar">
        {hasLive && (
          <div className="segmented" role="group" aria-label="Where it was sold">
            {(Object.keys(SALE_SOURCES) as SaleSource[]).map((key) => <button type="button" key={key} aria-pressed={source === key} onClick={() => setParam('type', key === 'all' ? '' : key)}>{SALE_SOURCES[key]}</button>)}
          </div>
        )}
        <select aria-label="Period" value={period} onChange={(e) => { setPeriod(e.target.value as SalePeriod); setLimit(50); }}>
          {Object.entries(SALE_PERIODS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </select>
        {period === 'custom' && (
          <>
            <DateInput aria-label="From" value={custom.from} onChange={(from) => setCustom((now) => ({ ...now, from }))} />
            <DateInput aria-label="To" value={custom.to} onChange={(to) => setCustom((now) => ({ ...now, to }))} />
          </>
        )}
        {codes.length > 0 && (
          <select aria-label="Live code" value={chosen} onChange={(e) => setCode(e.target.value)}>
            <option value="">All live codes</option>
            {codes.map((c) => <option key={c}>{c}</option>)}
          </select>
        )}
        <SearchBox label="Search sales" placeholder="Search invoice, customer, item or live code" value={query} onChange={(text) => setQuery(text)} />
      </div>
      {data && (
        <div className="grid stats">
          <Stat label={chosen ? `Live ${chosen} total` : 'Total sales'} value={amount(sum.total)} note={many(sum.count)} />
          <Stat label="Paid" value={amount(sum.paid)} note={many(sum.paidCount)} />
          <Stat label="Still to collect" value={amount(sum.unpaid)} note={many(sum.unpaidCount)} />
          <Stat label="Items sold" value={String(sum.pieces)} note="Pieces, without voided sales" />
        </div>
      )}
      <div className="status-chips" role="group" aria-label="Status">
        {STATUS_FILTERS.map((s) => (
          <button type="button" key={s} aria-pressed={status === s} onClick={() => setParam('status', s)}>
            {s === '' ? 'All' : s === 'unpaid' ? 'Not yet paid' : s}
            <span>{found.filter((i) => hasStatus(i, s)).length}</span>
          </button>
        ))}
      </div>
      {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      {loadError && <p className="error" role="alert">{loadError} <button onClick={() => void reload()}>Try again</button></p>}
      {!data && !loadError && <p className="muted">Loading sales…</p>}
      {data && !shown.length && (
        <div className="card sales-none">
          <strong>{all.length ? 'No sales match.' : 'No sales yet.'}</strong>
          {!all.length && <small className="muted">Sales saved in the point of sale or live selling show here.</small>}
          {all.length > 0 && period !== 'all' && <button type="button" onClick={() => setPeriod('all')}>Search all time</button>}
        </div>
      )}
      {shown.length > 0 && <SaleList invoices={shown.slice(0, limit)} consigned={data?.consigned} busy={busy !== ''} onOpen={setSelected} onEdit={setEditing} onPrint={print} onStatus={(invoice, next) => void change(invoice, next)} onRemit={(row) => void remit(row)} />}
      {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more ({shown.length - limit} left)</button>}
      {selected && (
        <InvoiceView
          invoice={selected}
          onClose={() => setSelected(null)}
          onPrint={() => {
            print(selected);
            setSelected(null);
          }}
          onEdit={() => {
            setEditing(selected);
            setSelected(null);
          }}
        />
      )}
      {editing && data && (
        <InvoiceDialog
          invoice={editing}
          items={data.items}
          onClose={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setMessage({ text, bad: false });
            void reload();
          }}
        />
      )}
      {receipt && <Print onDone={donePrinting}><Receipt {...receipt} /></Print>}
    </>
  );
}
