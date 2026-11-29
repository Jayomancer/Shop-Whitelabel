import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import shop from '@shop';
import { dayKey, type Expense } from '../core/finance';
import { matches } from '../core/format';
import { today, toStoredDate } from '../core/sales';
import { deleteExpense, listExpenses, loadExpenseChoices, saveExpense, saveExpenseCategories } from '../data/finance';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { Status } from '../ui/Status';
import { useApp } from '../ui/app-context';
import { ManyExpenses } from './ManyExpenses';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';

async function load() {
  const [expenses, choices] = await Promise.all([listExpenses(), loadExpenseChoices()]);
  return { expenses, choices };
}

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
  const { role } = useApp();
  const { data, error, reload } = useLoad(load);
  const { busy, message, run, clear } = useAction();
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [newCategory, setNewCategory] = useState('');

  const shown = (data?.expenses ?? []).filter((e) => dayKey(e.date).startsWith(month) && matches(query, e.description, e.category, e.paymentMethod));
  const total = shown.reduce((sum, e) => sum + Number(e.amount), 0);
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
      <div className="filters">
        <input type="month" aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value || today().slice(0, 7))} />
        <input type="search" aria-label="Search expenses" placeholder="Search expenses" value={query} onChange={(e) => setQuery(e.target.value)} />
        <button className="primary" disabled={!data} onClick={() => start()}>Add expense</button>
      </div>
      <Status message={draft ? null : message} error={error} loading={!data} onRetry={reload} />
      {data && !shown.length && <p className="muted">No expenses for this month{query && ' that match your search'}.</p>}
      <ul className="stack">
        {shown.map((e) => (
          <li className="card invoice" key={e.id}>
            <div>
              <strong>{e.description || e.category}</strong>
              <small className="muted">{new Date(`${dayKey(e.date)}T00:00:00`).toLocaleDateString(shop.locale)}, {e.category}, {e.paymentMethod}{e.autoApply && ', repeats monthly'}</small>
            </div>
            <span className="price">{amount(Number(e.amount))}</span>
            <button onClick={() => start(e)}>Edit</button>
          </li>
        ))}
      </ul>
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
              <label>Date<input type="date" required value={draft.day} onChange={(e) => set({ day: e.target.value })} /></label>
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
