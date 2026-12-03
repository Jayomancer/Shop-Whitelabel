import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import shop from '@shop';
import { byCategory, profitCards } from '../core/expenses-view';
import { dayKey, previousMonth, type Expense } from '../core/finance';
import { matches } from '../core/format';
import { stockTotals } from '../core/inventory-view';
import { groupInvoices, today, toStoredDate } from '../core/sales';
import { listItems, listSales } from '../data/api';
import { deleteExpense, listExpenses, loadConsignment, loadExpenseChoices, saveExpense, saveExpenseCategories } from '../data/finance';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { Status } from '../ui/Status';
import { useApp } from '../ui/app-context';
import { ManyExpenses } from './ManyExpenses';
import { ProfitCards } from './expenses/ProfitCards';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { DateInput } from '../ui/DateInput';
import { showDate } from '../core/dates';
import { SearchBox } from '../ui/SearchBox';

interface Draft {
  id: number | null;
  day: string;
  /** The saved date, kept when the day is not changed. */
  saved: string;
  category: string;
  description: string;
  amount: string;
  paymentMethod: string;
  autoApply: boolean;
}

/** Keeps a saved value selectable even after it was removed from the list. */
const withValue = (list: string[], value: string) => (value && !list.includes(value) ? [...list, value] : list);

export function Expenses() {
  const { role, flags } = useApp();
  // Profit is for managers, and needs sales to be switched on.
  const profit = role !== 'cashier' && flags.sales;
  const load = useCallback(async () => {
    const [expenses, choices, sales, items, consignment] = await Promise.all([
      listExpenses(),
      loadExpenseChoices(),
      profit ? listSales() : [],
      profit && flags.inventory ? listItems() : [],
      profit && flags.consignment ? loadConsignment() : { settlements: [], items: [], defaults: {} },
    ]);
    return { expenses, choices, invoices: groupInvoices(sales), stock: stockTotals(items).cost, consignment };
  }, [profit, flags]);
  const { data, error, reload } = useLoad(load);
  const { busy, message, run, clear } = useAction();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [newCategory, setNewCategory] = useState('');

  const [category, setCategory] = useState('');
  const [limit, setLimit] = useState(50);

  // An empty month means all time.
  const inMonth = (data?.expenses ?? []).filter((e) => dayKey(e.date).startsWith(month));
  const categories = byCategory(inMonth).map((c) => c.name);
  const chosen = categories.includes(category) ? category : '';
  const shown = inMonth.filter((e) => (!chosen || (e.category || 'Other') === chosen) && matches(query, e.description, e.category, e.paymentMethod));
  const total = shown.reduce((sum, e) => sum + Number(e.amount), 0);
  const split = byCategory(shown);
  const thisMonth = today().slice(0, 7);
  const periods = [['This month', thisMonth], ['Last month', previousMonth(thisMonth)], ['All time', '']] as const;
  const periodName = month ? new Date(`${month}-01T12:00:00`).toLocaleDateString(shop.locale, { month: 'long', year: 'numeric' }) : 'All time';
  const set = (patch: Partial<Draft>) => setDraft((d) => d && { ...d, ...patch });
  const [params, setParams] = useSearchParams();

  const start = (e?: Expense) =>
    setDraft({
      id: e?.id ?? null,
      day: e ? dayKey(e.date) : today(),
      saved: e?.date ?? '',
      category: e?.category ?? data!.choices.usual,
      description: e?.description ?? '',
      amount: e ? String(e.amount) : '',
      paymentMethod: e?.paymentMethod ?? data!.choices.methods[0]!,
      autoApply: e?.autoApply ?? false,
    });

  // The home screen's "Add expense" opens the form as soon as the choices are loaded.
  useEffect(() => {
    if (!data || !params.has('add')) return;
    start();
    setParams({}, { replace: true });
  }, [data, params]); // eslint-disable-line react-hooks/exhaustive-deps

  async function submit(event: FormEvent) {
    event.preventDefault();
    const d = draft!;
    const date = d.saved && dayKey(d.saved) === d.day ? d.saved : toStoredDate(d.day);
    const value = { date, category: d.category, description: d.description, amount: Number(d.amount), paymentMethod: d.paymentMethod, autoApply: d.autoApply };
    if (await run(() => saveExpense(value, d.id), 'Expense saved.')) setDraft(null);
    await reload();
  }

  async function remove(id: number) {
    if (!window.confirm('Delete this expense?')) return;
    if (await run(() => deleteExpense(id), 'Expense deleted.')) setDraft(null);
    await reload();
  }

  async function changeCategories(next: string[]) {
    if (await run(() => saveExpenseCategories(next), 'Categories saved.')) setNewCategory('');
    await reload();
  }

  return (
    <>
      <Banner title="Expenses">{data ? `${amount(total)} in this view` : 'What the business spends'}</Banner>
      <div className="filters" role="group" aria-label="Period">
        {periods.map(([label, value]) => (
          <button key={label} className={month === value ? 'primary' : ''} aria-pressed={month === value} onClick={() => { setMonth(value); setLimit(50); }}>{label}</button>
        ))}
        <input type="month" aria-label="Month" value={month} onChange={(e) => { setMonth(e.target.value); setLimit(50); }} />
      </div>
      {data && profit && <ProfitCards period={periodName} cards={profitCards(data.invoices, data.expenses, month, data.consignment)} stock={flags.inventory ? data.stock : null} consignment={flags.consignment} />}
      <div className="filters">
        <SearchBox label="Search expenses" placeholder="Search expenses" value={query} onChange={(text) => setQuery(text)} />
        <select aria-label="Category" value={chosen} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="primary" disabled={!data} onClick={() => start()}>Add expense</button>
      </div>
      <Status message={draft ? null : message} error={error} loading={!data} onRetry={reload} />
      {data && !shown.length && <p className="card sales-none muted">{data.expenses.length ? 'No expenses match these filters.' : 'No expenses yet.'}</p>}
      {shown.length > 0 && (
        <div className="exp-layout">
          <div className="table-wrap card">
            <table className="exp-table">
              <caption className="sr-only">Recorded expenses</caption>
              <thead><tr><th>Date</th><th>What for</th><th>Category</th><th>Paid with</th><th className="num">Amount</th><th><span className="sr-only">Edit</span></th></tr></thead>
              <tbody>
                {shown.slice(0, limit).map((e) => (
                  <tr key={e.id}>
                    <td className="k-date">{showDate(dayKey(e.date))}</td>
                    <td className="k-what"><strong>{e.description || e.category}</strong>{e.autoApply && <small className="muted">Repeats monthly</small>}</td>
                    <td className="k-cat">{e.category || 'Other'}</td>
                    <td className="k-method">{e.paymentMethod}</td>
                    <td className="num k-amt"><strong className="price">{amount(Number(e.amount))}</strong></td>
                    <td className="k-actions"><button type="button" aria-label={`Edit ${e.description || e.category}`} onClick={() => start(e)}>Edit</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="muted exp-count">{shown.length} {shown.length === 1 ? 'entry' : 'entries'}, {amount(total)}</p>
          </div>
          {split.length > 1 && (
            <section className="card">
              <h2>Where the money went</h2>
              <ul className="ranking">
                {split.slice(0, 6).map((c) => (
                  <li key={c.name}>
                    <span className="r-name">{c.name}</span>
                    <span>{amount(c.total)} <small className="muted">{Math.round((c.total / total) * 100)}%</small></span>
                    <progress aria-label={`${c.name} share of spending`} max={total} value={c.total} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
      {shown.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more</button>}
      {data && role !== 'cashier' && <ManyExpenses reload={reload} />}
      {data && (
        <details className="card">
          <summary>Expense categories</summary>
          <ul className="stack">
            {data.choices.categories.map((c) => (
              <li className="row" key={c}>
                <span>{c}</span>
                <button disabled={busy || data.choices.categories.length === 1} onClick={() => void changeCategories(data.choices.categories.filter((x) => x !== c))}>Remove</button>
              </li>
            ))}
          </ul>
          <form
            className="filters"
            onSubmit={(e) => {
              e.preventDefault();
              const name = newCategory.trim();
              if (name && !data.choices.categories.includes(name)) void changeCategories([...data.choices.categories, name].sort((a, b) => a.localeCompare(b)));
            }}
          >
            <input aria-label="New category" placeholder="New category" maxLength={60} value={newCategory} onChange={(e) => setNewCategory(e.target.value)} />
            <button disabled={busy}>Add</button>
          </form>
        </details>
      )}
      {draft && data && (
        <Dialog title={draft.id === null ? 'Add expense' : 'Edit expense'} onClose={() => { clear(); setDraft(null); }}>
          <form className="stack" onSubmit={submit}>
            <label>What was it for?<input required maxLength={300} value={draft.description} onChange={(e) => set({ description: e.target.value })} /></label>
            <div className="fields">
              <label>Amount<input type="number" required min="0.01" step="0.01" inputMode="decimal" value={draft.amount} onChange={(e) => set({ amount: e.target.value })} /></label>
              <label>Date<DateInput required value={draft.day} onChange={(day) => set({ day })} /></label>
            </div>
            <label>
              Category
              <select value={draft.category} onChange={(e) => set({ category: e.target.value })}>
                {withValue(data.choices.categories, draft.category).map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>
              Paid with
              <select value={draft.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value })}>
                {withValue(data.choices.methods, draft.paymentMethod).map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={draft.autoApply} onChange={(e) => set({ autoApply: e.target.checked })} />Mark as repeating monthly</label>
            <Status message={message?.bad ? message : null} />
            <div className="actions">
              {draft.id !== null && <button type="button" className="danger" disabled={busy} onClick={() => void remove(draft.id!)}>Delete</button>}
              <button className="primary" disabled={busy}>Save</button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
