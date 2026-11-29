import { useState, type FormEvent } from 'react';
import { readExpenseLines } from '../core/expense-lines';
import { addExpenses } from '../data/finance';
import { amount } from '../ui/money';
import { Status } from '../ui/Status';
import { useAction } from '../ui/use-action';

export function ManyExpenses({ reload }: { reload: () => Promise<void> }) {
  const [text, setText] = useState('');
  const [monthly, setMonthly] = useState(true);
  const { busy, message, run } = useAction();
  const { rows, errors } = readExpenseLines(text);
  const total = rows.reduce((sum, r) => sum + r.amount, 0);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (errors.length || !rows.length) return;
    if (!window.confirm(`Add ${rows.length} expenses totalling ${amount(total)}, dated today?`)) return;
    if (await run(() => addExpenses(rows, monthly), `Added ${rows.length}.`)) setText('');
    await reload();
  }

  return (
    <details className="card">
      <summary>Add many at once</summary>
      <form className="stack" onSubmit={submit}>
        <label>One per line, as name, amount<textarea rows={5} placeholder={'Rent, 5000\nInternet, 1500'} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <label className="check"><input type="checkbox" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} />These repeat every month</label>
        <p className="muted">Saved as paid in cash, dated today, under your usual expense category.</p>
        {errors.length > 0 && <p className="error">{errors.slice(0, 5).join(' ')}</p>}
        <Status message={message} />
        <button className="primary" disabled={busy || !rows.length || errors.length > 0}>Add {rows.length || ''} {rows.length === 1 ? 'expense' : 'expenses'}</button>
      </form>
    </details>
  );
}
