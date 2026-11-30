import { useCallback, useState } from 'react';
import shop from '@shop';
import { consignRows, consignSummary, inReport, statementRows } from '../core/consign';
import type { Range } from '../core/dashboard';
import { showDate } from '../core/dates';
import { consignorReport, REPORT_PERIODS, reportRange, salesReport, shiftMonth, stockReport, unpaidReport, type ReportPeriod } from '../core/reports';
import { groupInvoices, today } from '../core/sales';
import { toXlsx } from '../core/xlsx';
import { listItems, listSales } from '../data/api';
import { listExpenses, loadConsignment } from '../data/finance';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { DateInput } from '../ui/DateInput';
import { readDevice, writeDevice } from '../ui/device';
import { downloadFile } from '../ui/download';
import { MenuIcon } from '../ui/MenuIcon';
import { amount } from '../ui/money';
import { Print } from '../ui/Print';
import { Status } from '../ui/Status';
import { useLoad } from '../ui/use-load';
import { Breakdown } from './reports/Breakdown';
import { Consignors, Stock, Unpaid } from './reports/Others';
import { Overview } from './reports/Overview';
import { PrintReport } from './reports/PrintReport';
import { reportSheets } from './reports/sheets';

async function load() {
  const [sales, expenses, consignment, items] = await Promise.all([listSales(), listExpenses(), loadConsignment(), listItems()]);
  return { sales, invoices: groupInvoices(sales), expenses, consignment, items };
}

const VIEWS = { overview: 'Overview', breakdown: 'Breakdown', unpaid: 'Unpaid', consignors: 'Consignors', stock: 'Stock' } as const;
type View = keyof typeof VIEWS;
const EXCEL = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export function Reports() {
  const { flags } = useApp();
  const { data, error, reload } = useLoad(load);
  const [period, setPeriod] = useState<ReportPeriod>(() => {
    const saved = readDevice<string>('reportPeriod', 'this_month');
    return REPORT_PERIODS.some(([p]) => p === saved) ? (saved as ReportPeriod) : 'this_month';
  });
  const [comparing, setComparing] = useState(() => readDevice('reportCompare', true));
  const [custom, setCustom] = useState<Range>(() => ({ from: `${today().slice(0, 7)}-01`, to: today() }));
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [shown, setShown] = useState<View>('overview');
  /** What is on the printer: the whole report, or one consignor's name. */
  const [printing, setPrinting] = useState<{ consignor?: string } | null>(null);
  const donePrinting = useCallback(() => setPrinting(null), []);

  const dates = reportRange(period, today(), custom, month);
  const periodName = period === 'all' ? 'All time' : `${showDate(dates.range.from)} to ${showDate(dates.range.to)}`;
  const view = data && {
    title: periodName,
    report: salesReport(data.invoices, data.expenses, data.items, dates.range, data.consignment),
    before: comparing && dates.before ? salesReport(data.invoices, data.expenses, data.items, dates.before, data.consignment) : null,
    unpaid: flags.sales ? unpaidReport(data.invoices, today()) : null,
    consignors: flags.consignment ? consignorReport(data.sales, data.consignment, dates.range) : null,
    stock: flags.inventory ? stockReport(data.items, data.sales, today()) : null,
  };
  const counts: Partial<Record<View, number>> = { unpaid: view?.unpaid?.list.length, consignors: view?.consignors?.length };
  const views = (Object.keys(VIEWS) as View[]).filter((v) => v === 'overview' || v === 'breakdown' || view?.[v]);
  const allDates = shown === 'unpaid' || shown === 'stock';

  const statementOf = (name: string) => inReport(consignRows(data!.sales, data!.consignment), name, dates.range.from, dates.range.to);
  const fileDates = period === 'all' ? 'all time' : `${dates.range.from} to ${dates.range.to}`;
  const save = (name: string, sheets: Parameters<typeof toXlsx>[0]) => downloadFile(`${name.replace(/[\\/:*?"<>|]/g, ' ')} ${fileDates}.xlsx`, new Blob([toXlsx(sheets)], { type: EXCEL }));

  function statement(name: string) {
    const rows = statementOf(name);
    const sum = consignSummary(rows);
    return (
      <div className="report-print">
        <h1>{shop.name}: consignor report</h1>
        <p><strong>{name}</strong><br />{periodName}. Printed {showDate(today())}.</p>
        <table>
          <tbody>
            {statementRows(rows).slice(0, rows.length + 1).map((row, i) => (
              <tr key={i}>{row.map((cell, j) => (i ? <td key={j}>{typeof cell === 'number' && (j === 5 || j >= 8) ? amount(cell) : cell}</td> : <th key={j}>{cell}</th>))}</tr>
            ))}
          </tbody>
        </table>
        <p>Total owed, all sales: {amount(sum.owed)}<br />Shop share, all sales: {amount(sum.shopShare)}<br />Owed on paid sales: {amount(sum.paidOwed)}<br /><strong>Still owed (paid, not yet remitted): {amount(sum.toRemit)}</strong></p>
      </div>
    );
  }

  return (
    <>
      <Banner
        title="Reports"
        actions={
          <>
            <button type="button" className="button" disabled={!data} onClick={() => void reload()}>Refresh</button>
            <button type="button" className="button with-icon" disabled={!view} onClick={() => save('Sales report', reportSheets(view!))}><MenuIcon name="download" />Excel</button>
            <button type="button" className="button" disabled={!view} onClick={() => setPrinting({})}>Print or PDF</button>
          </>
        }
      >
        Sales and profit. Only paid sales count as revenue.
      </Banner>
      <div className="filters rep-bar">
        <select aria-label="Dates" value={period} onChange={(e) => { setPeriod(e.target.value as ReportPeriod); writeDevice('reportPeriod', e.target.value); }}>
          {REPORT_PERIODS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        {period === 'month' && (
          <span className="month-step">
            <button type="button" aria-label="Month before" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
            <input type="month" aria-label="Month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            <button type="button" aria-label="Month after" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
          </span>
        )}
        {period === 'custom' && (
          <>
            <DateInput aria-label="From" value={custom.from} onChange={(day) => day && setCustom({ ...custom, from: day })} />
            <DateInput aria-label="To" value={custom.to} onChange={(day) => day && setCustom({ ...custom, to: day })} />
          </>
        )}
        {period !== 'all' && (
          <label className="check"><input type="checkbox" checked={comparing} onChange={(e) => { setComparing(e.target.checked); writeDevice('reportCompare', e.target.checked); }} />Compare with before</label>
        )}
        <span className="muted rep-dates">{allDates ? 'All dates' : periodName}</span>
      </div>
      <div className="status-chips" role="group" aria-label="Report">
        {views.map((v) => (
          <button type="button" key={v} aria-pressed={shown === v} onClick={() => setShown(v)}>
            {VIEWS[v]}
            {counts[v] !== undefined && <span>{counts[v]}</span>}
          </button>
        ))}
      </div>
      <Status error={error} loading={!data} onRetry={reload} />
      {view && (
        <>
          {shown === 'overview' && <Overview report={view.report} before={view.before} range={dates.range} expenses={!!flags.expenses} />}
          {shown === 'breakdown' && <Breakdown report={view.report} />}
          {shown === 'unpaid' && view.unpaid && <Unpaid unpaid={view.unpaid} />}
          {shown === 'consignors' && view.consignors && <Consignors list={view.consignors} onExcel={(name) => save(`Consignor report ${name}`, [{ name: 'Consignor report', rows: statementRows(statementOf(name)) }])} onPrint={(consignor) => setPrinting({ consignor })} />}
          {shown === 'stock' && view.stock && <Stock stock={view.stock} consigned={!!flags.consignment} />}
          {printing && <Print onDone={donePrinting}>{printing.consignor ? statement(printing.consignor) : <PrintReport period={periodName} sheets={reportSheets(view)} />}</Print>}
        </>
      )}
    </>
  );
}
