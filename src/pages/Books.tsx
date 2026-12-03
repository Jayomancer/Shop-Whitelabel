import { useRef, useState } from 'react';
import { bookChecks, bookRows, cleanNumber, dailySummary, DISCLAIMER, isDuplicate, isVat, monthsBetween, needsNumber, numberOf, period, previousMonth, SMALL_SALE, totalRows, transactions, yearTotals, type Mode } from '../core/books';
import { dayKey } from '../core/finance';
import { groupInvoices } from '../core/sales';
import { listSales } from '../data/api';
import { loadBooks, saveMonthEntry } from '../data/books';
import { Banner } from '../ui/Banner';
import { downloadCsv } from '../ui/download';
import { amount } from '../ui/money';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { DateInput } from '../ui/DateInput';
import { showDate } from '../core/dates';

async function load() {
  const [books, sales] = await Promise.all([loadBooks(), listSales()]);
  return { ...books, invoices: groupInvoices(sales) };
}

const TABS = { book: 'Sales book', daily: 'Daily summary', totals: 'Quarter totals' } as const;
const SHOWN = 100;

/** Saves when the box is left, only if something changed. */
function NumberBox({ label, saved, missing, onSave }: { label: string; saved: string; missing: boolean; onSave: (value: string) => void }) {
  return (
    <input
      key={saved}
      className={missing && !saved ? 'missing' : ''}
      aria-label={label}
      maxLength={40}
      defaultValue={saved}
      placeholder={missing ? 'Required' : 'Optional'}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={(e) => cleanNumber(e.target.value) !== saved && onSave(cleanNumber(e.target.value))}
    />
  );
}

export function Books() {
  const { data, error, reload } = useLoad(load);
  const { message, run } = useAction();
  const today = dayKey(new Date().toISOString());
  const [tab, setTab] = useState<keyof typeof TABS>('book');
  const [mode, setMode] = useState<Mode>('month');
  const [day, setDay] = useState(today);
  const [limit, setLimit] = useState(SHOWN);
  // Saves go one after another, so two quick entries in a month do not overwrite each other.
  const queue = useRef(Promise.resolve());

  const range = period(mode, day);
  const list = data ? transactions(data.invoices, range.from, range.to) : [];
  const year = day.slice(0, 4);
  const last = previousMonth(today);

  function save(entries: [kind: 'inv' | 'chk', month: string, name: string, value: string][]) {
    if (!entries.length) return;
    queue.current = queue.current.then(async () => {
      await run(async () => {
        for (const entry of entries) await saveMonthEntry(...entry);
      }, 'Saved.');
      await reload();
    });
  }

  function download() {
    downloadCsv(`cash-receipts-book-${range.label}`, bookRows(data!.profile, data!.numbers, list, range.label));
    // Only a finished month counts as downloaded for the checklist.
    save(monthsBetween(range.from, range.to).filter((m) => mode !== 'day' && m < today.slice(0, 7)).map((m) => ['chk', m, 'exported', today]));
  }

  if (!data) {
    return (
      <>
        <Banner title="Books & Sales">Sales records for your accountant (beta)</Banner>
        <Status message={null} error={error} loading onRetry={reload} />
      </>
    );
  }
  const { profile, numbers, checklist } = data;
  const missing = list.filter((t) => needsNumber(profile, t.gross) && !numberOf(numbers, t.ref, t.day));
  const days = dailySummary(list, profile);
  const combined = days.filter((d) => d.needsCombined && !numberOf(numbers, `agg:${d.day}`, d.day));
  const checks = bookChecks(profile, numbers, list, today);
  const notDownloaded = Number(today.slice(8)) >= 5 && !checklist[last]?.exported && transactions(data.invoices, `${last}-01`, `${last}-31`).length > 0;
  const month = range.from.slice(0, 7);
  const totals = tab === 'totals' ? yearTotals(data.invoices, year) : null;

  return (
    <>
      <Banner title="Books & Sales">Sales records for your accountant (beta)</Banner>
      <p className="card muted">{DISCLAIMER}</p>
      {!profile.q.regime && <p className="muted">Set your tax setup and TIN in Settings, under Tax (BIR). It changes which sales need an invoice number.</p>}
      <div className="grid stats compact-stats">
        <Stat label={`Gross sales, ${range.label}`} value={amount(list.reduce((s, t) => s + t.gross, 0))} />
        <Stat label="Paid sales" value={String(list.length)} />
        <Stat label="Need an invoice number" value={String(missing.length)} bad={missing.length > 0} />
        <Stat label="Days needing a combined invoice" value={String(combined.length)} bad={combined.length > 0} />
      </div>
      <Status message={message} error={error} onRetry={reload} />
      {checks.map((c) => <p className={c.serious ? 'card error' : 'card'} key={c.text}>{c.serious ? 'Fix this: ' : 'Check: '}{c.text}</p>)}
      {notDownloaded && (
        <p className="card">Download the sales list for {last} and keep a copy outside the app. <button onClick={() => { setTab('book'); setMode('month'); setDay(`${last}-01`); }}>Open {last}</button></p>
      )}
      <div className="filters" role="group" aria-label="View">
        {(Object.keys(TABS) as (keyof typeof TABS)[]).map((t) => <button key={t} className={tab === t ? 'primary' : ''} aria-pressed={tab === t} onClick={() => setTab(t)}>{TABS[t]}</button>)}
      </div>
      <div className="filters">
        {tab !== 'totals' && (
          <select aria-label="Period" value={mode} onChange={(e) => { setMode(e.target.value as Mode); setLimit(SHOWN); }}>
            <option value="day">Day</option>
            <option value="month">Month</option>
            <option value="quarter">Quarter</option>
            <option value="year">Year</option>
          </select>
        )}
        <label>{tab === 'totals' ? 'Any day in the year' : 'Any day in the period'}<DateInput value={day} onChange={(next) => next && setDay(next)} /></label>
        {tab === 'book' && <button className="primary" disabled={!list.length} onClick={download}>Download sales book</button>}
        {totals && <button className="primary" disabled={!totals.year.count} onClick={() => downloadCsv(`gross-sales-${year}`, totalRows(profile, totals, year))}>Download summary</button>}
      </div>

      {tab === 'book' && (
        <>
          <p className="muted">{isVat(profile) ? 'Every sale needs an invoice number.' : `Sales of ₱${SMALL_SALE} or more need an invoice number.`} It saves when you leave the box.</p>
          {!list.length && <p className="card sales-none muted">No paid sales in this period.</p>}
          {list.length > 0 && (
            <div className="table-wrap card">
              <table className="exp-table">
                <caption className="sr-only">Paid sales</caption>
                <thead><tr><th>Date</th><th>Sale</th><th>Invoice</th><th className="num">Gross</th><th>BIR invoice number</th></tr></thead>
                <tbody>
                  {list.slice(0, limit).map((t) => {
                    const saved = numberOf(numbers, t.ref, t.day);
                    return (
                      <tr key={t.ref}>
                        <td className="k-date">{showDate(t.day)}</td>
                        <td className="k-what"><strong>{t.customer}</strong><small className="muted">{t.items}</small></td>
                        <td className="k-cat">{t.ref}</td>
                        <td className="num k-amt"><strong className="price">{amount(t.gross)}</strong></td>
                        <td className="k-actions">
                          {isDuplicate(numbers, t.ref, saved) && <span className="tag ready">Used twice?</span>}
                          <NumberBox label={`BIR invoice number for ${t.ref}`} saved={saved} missing={needsNumber(profile, t.gross)} onSave={(v) => save([['inv', t.day.slice(0, 7), t.ref, v]])} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {list.length > limit && <button onClick={() => setLimit(limit + SHOWN)}>Show more</button>}
        </>
      )}

      {tab === 'daily' && (
        <>
          <p className="muted">{isVat(profile) ? 'You are set as VAT-registered, so each sale has its own invoice.' : `Sales under ₱${SMALL_SALE} can share one invoice at the end of the day when together they reach ₱${SMALL_SALE}.`}</p>
          {!days.length && <p className="card sales-none muted">No paid sales in this period.</p>}
          {days.length > 0 && (
            <div className="table-wrap card">
              <table className="exp-table">
                <caption className="sr-only">Days</caption>
                <thead><tr><th>Day</th><th>Sales</th><th className="num">Gross</th><th>Combined invoice</th></tr></thead>
                <tbody>
                  {days.map((d) => (
                    <tr key={d.day}>
                      <td className="k-date">{showDate(d.day)}</td>
                      <td className="k-what"><strong>{d.count} {d.count === 1 ? 'sale' : 'sales'}</strong><small className="muted">{d.smallCount} under ₱{SMALL_SALE} ({amount(d.smallTotal)})</small></td>
                      <td className="num k-amt"><strong className="price">{amount(d.gross)}</strong></td>
                      <td className="k-actions">
                        {d.needsCombined
                  ? <NumberBox label={`Combined invoice number for ${d.day}`} saved={numberOf(numbers, `agg:${d.day}`, d.day)} missing onSave={(v) => save([['inv', d.day.slice(0, 7), `agg:${d.day}`, v]])} />
                  : <span className="tag">Not needed</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {totals && (
        <div className="card">
          <p className="muted">Full gross sales per month and quarter, for your quarterly returns.</p>
          <table className="plain">
            <thead><tr><th>Month</th><th>Sales</th><th>Gross sales</th></tr></thead>
            <tbody>
              {totals.quarters.flatMap((q, i) => [
                ...totals.months.slice(i * 3, i * 3 + 3).map((m) => <tr key={m.month}><td>{m.month}</td><td>{m.count}</td><td>{amount(m.gross)}</td></tr>),
                <tr className="sum" key={`q${i}`}><td>Quarter {i + 1}</td><td>{q.count}</td><td>{amount(q.gross)}</td></tr>,
              ])}
              <tr className="sum"><td>Year {year}</td><td>{totals.year.count}</td><td>{amount(totals.year.gross)}</td></tr>
            </tbody>
          </table>
        </div>
      )}

      {tab !== 'totals' && mode === 'month' && (
        <section className="card stack">
          <h2>Month-end checklist, {month}</h2>
          <label className="check"><input type="checkbox" disabled checked={list.length > 0 && !missing.length} readOnly />Every sale that needs one has an invoice number</label>
          <label className="check"><input type="checkbox" disabled checked={!!checklist[month]?.exported} readOnly />Downloaded this month’s sales list after the month ended</label>
          {([['sent', 'Sent the list to my accountant (or filed it myself)'], ['saved', 'Saved a copy of the list outside this app']] as const).map(([key, label]) => (
            <label className="check" key={key}>
              <input type="checkbox" checked={!!checklist[month]?.[key]} onChange={(e) => save([['chk', month, key, e.target.checked ? today : '']])} />
              {label}
            </label>
          ))}
        </section>
      )}
    </>
  );
}
