import { useState, type FormEvent, type ReactNode } from 'react';
import shop from '@shop';
import { moneySummary, transferNote, transferText, type Movement } from '../core/finance';
import { categoriesFor, usualSavings } from '../core/money-config';
import { today } from '../core/sales';
import { addContribution, addFund, addMovements, deleteContribution, deleteMovement, loadMoney, saveFundTarget, updateMovements } from '../data/finance';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { Customize } from './money/Customize';
import { DateInput } from '../ui/DateInput';
import { showDate } from '../core/dates';

const day = showDate;

type Open =
  | { kind: 'movement'; type: 'in' | 'out'; old?: Movement }
  | { kind: 'transfer'; old?: Movement }
  | { kind: 'save'; fundId: string }
  | { kind: 'fund'; fundId?: string };

function Choice({ label, name, options, value }: { label: string; name: string; options: string[]; value?: string }) {
  const all = value && !options.includes(value) ? [...options, value] : options;
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>{all.map((o) => <option key={o}>{o}</option>)}</select>
    </label>
  );
}

const AmountField = ({ value, label = 'Amount', min = '0.01' }: { value?: number; label?: string; min?: string }) => (
  <label>{label}<input name="amount" type="number" required min={min} step="0.01" inputMode="decimal" defaultValue={value} /></label>
);
const DateField = ({ value }: { value?: string }) => <label>Date<DateInput name="date" required defaultValue={value ?? today()} /></label>;
const Note = ({ value }: { value?: string }) => <label>Note (optional)<input name="note" maxLength={300} defaultValue={value} /></label>;

export function Money() {
  const { data, error, reload } = useLoad(loadMoney);
  const { busy, message, run, clear } = useAction();
  const [open, setOpen] = useState<Open | null>(null);
  const [limit, setLimit] = useState(50);
  const [customizing, setCustomizing] = useState(false);
  const accounts = data?.config.accounts ?? [];
  const usual = data ? usualSavings(accounts, shop.money.savingsAccount) : '';
  const summary = data && moneySummary(data.movements, data.funds, data.contributions, accounts, usual, today().slice(0, 7));
  const names = summary?.accounts.map((a) => a.name) ?? accounts;

  async function save(action: () => Promise<void>, done: string) {
    if (await run(action, done)) setOpen(null);
    await reload();
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (key: string) => String(form.get(key) ?? '').trim();
    const value = Number(get('amount'));
    const date = get('date');
    const note = get('note');
    const o = open!;
    if (o.kind === 'movement') {
      const row = { date, type: o.type, account: get('account'), category: get('category'), description: note, amount: value, transferId: null };
      void save(() => (o.old ? updateMovements([{ ...row, id: o.old.id }]) : addMovements([row])), 'Saved.');
    } else if (o.kind === 'transfer') {
      if (o.old) {
        const pair = data!.movements.filter((m) => m.transferId === o.old!.transferId);
        const from = pair.find((m) => m.type === 'out')?.account ?? '';
        const to = pair.find((m) => m.type === 'in')?.account ?? '';
        void save(() => updateMovements(pair.map((m) => ({ ...m, date, amount: value, description: m.type === 'out' ? transferText('To', to, note) : transferText('From', from, note) }))), 'Transfer saved.');
        return;
      }
      const from = get('from');
      const to = get('to');
      if (from === to) {
        void run(() => Promise.reject(new Error('Choose two different accounts.')), '');
        return;
      }
      const transferId = crypto.randomUUID();
      const base = { date, category: 'Transfer', amount: value, transferId };
      void save(() => addMovements([
        { ...base, type: 'out', account: from, description: transferText('To', to, note) },
        { ...base, type: 'in', account: to, description: transferText('From', from, note) },
      ]), 'Money moved.');
    } else if (o.kind === 'save') {
      void save(() => addContribution({ fundId: o.fundId, date, amount: value, description: note || 'Savings contribution' }, get('account')), 'Savings protected.');
    } else if (o.fundId) {
      void save(() => saveFundTarget(o.fundId!, value), 'Monthly target saved.');
    } else {
      void save(() => addFund(get('name')), 'Savings fund added.');
    }
  }

  const fund = open && 'fundId' in open ? summary?.savings.find((f) => f.id === open.fundId) : undefined;
  let title = '';
  let fields: ReactNode = null;
  if (open?.kind === 'movement') {
    title = open.old ? 'Edit record' : open.type === 'in' ? 'Money in' : 'Money out';
    fields = (
      <>
        <div className="fields"><AmountField value={open.old?.amount} /><DateField value={open.old?.date} /></div>
        <Choice label={open.type === 'in' ? 'Put into' : 'Taken from'} name="account" options={names} value={open.old?.account} />
        <Choice label="Category" name="category" options={categoriesFor(open.type, data!.config.cats)} value={open.old?.category} />
        <Note value={open.old?.description} />
      </>
    );
  } else if (open?.kind === 'transfer') {
    title = open.old ? 'Edit transfer' : 'Move money';
    fields = (
      <>
        {!open.old && <div className="fields"><Choice label="From" name="from" options={names} /><Choice label="To" name="to" options={names} value={names[1]} /></div>}
        <div className="fields"><AmountField value={open.old?.amount} /><DateField value={open.old?.date} /></div>
        <Note value={open.old && transferNote(open.old.description)} />
      </>
    );
  } else if (open?.kind === 'save') {
    title = `Add to ${fund?.name ?? 'savings'}`;
    fields = (
      <>
        <div className="fields"><AmountField /><DateField /></div>
        <Choice label="Kept in (applies to this whole fund)" name="account" options={names} value={fund?.account} />
        <Note />
      </>
    );
  } else if (open?.kind === 'fund') {
    title = fund ? `Monthly target for ${fund.name}` : 'New savings fund';
    fields = fund ? <AmountField label="Target (0 for none)" min="0" value={fund.monthlyTarget} /> : <label>Name<input name="name" required maxLength={60} /></label>;
  }

  return (
    <>
      <Banner title="Money">Your own money records. Sales and expenses are not added here by themselves.</Banner>
      <div className="filters act-grid">
        <button className="primary" disabled={!data} onClick={() => setOpen({ kind: 'movement', type: 'in' })}>Money in</button>
        <button disabled={!data} onClick={() => setOpen({ kind: 'movement', type: 'out' })}>Money out</button>
        <button disabled={!data} onClick={() => setOpen({ kind: 'transfer' })}>Move between accounts</button>
        <button disabled={!data} onClick={() => setCustomizing(true)}>Accounts and categories</button>
      </div>
      <Status message={open || customizing ? null : message} error={error} loading={!data} onRetry={reload} />
      {data && summary && (
        <>
          <div className="grid stats compact-stats">
            <Stat label="Total balance" value={amount(summary.total)} bad={summary.total < 0} />
            <Stat label="Protected savings" value={amount(summary.protected)} />
            <Stat label="Spendable" value={amount(summary.spendable)} bad={summary.spendable < 0} />
            <Stat label="All money in and out" value={amount(summary.moneyIn)} note={`In. Out: ${amount(summary.moneyOut)}`} />
          </div>
          <section className="stack">
            <h2>Accounts</h2>
            <div className="grid stats compact-stats">
              {summary.accounts.map((a) => (
                <Stat key={a.name} label={a.name} value={amount(a.balance)} bad={a.balance < 0} note={a.protected ? `Spendable: ${amount(a.balance - a.protected)}` : undefined} />
              ))}
            </div>
          </section>
          <section className="stack">
            <div className="row"><h2>Protected savings</h2><button onClick={() => setOpen({ kind: 'fund' })}>New fund</button></div>
            <div className="grid">
              {summary.savings.map((f) => (
                <div className="card" key={f.id}>
                  <strong>{f.name}</strong>
                  <span className="price">{amount(f.total)}</span>
                  <small className="muted">Kept in {f.account}</small>
                  <small>This month: {amount(f.thisMonth)}{Number(f.monthlyTarget) > 0 && ` of ${amount(Number(f.monthlyTarget))}`}</small>
                  {Number(f.monthlyTarget) > 0 && <progress aria-label={`${f.name} monthly target`} max={Number(f.monthlyTarget)} value={f.thisMonth} />}
                  <div className="actions">
                    <button onClick={() => setOpen({ kind: 'save', fundId: f.id })}>Add money</button>
                    <button onClick={() => setOpen({ kind: 'fund', fundId: f.id })}>Target</button>
                  </div>
                  <details>
                    <summary>Entries</summary>
                    <ul className="stack">
                      {data.contributions.filter((c) => c.fundId === f.id).slice(0, 30).map((c) => (
                        <li className="row" key={c.id}>
                          <span>{day(c.date)}, {amount(Number(c.amount))}</span>
                          <button disabled={busy} onClick={() => window.confirm('Delete this entry? The money becomes spendable again.') && void save(() => deleteContribution(c.id), 'Entry deleted.')}>Delete</button>
                        </li>
                      ))}
                    </ul>
                  </details>
                </div>
              ))}
            </div>
          </section>
          <section className="stack">
            <h2>History</h2>
            {!data.movements.length && <p className="card sales-none muted">Nothing yet. Start by adding the current balance of each account as money in.</p>}
            {data.movements.length > 0 && (
              <div className="table-wrap card">
                <table className="exp-table">
                  <caption className="sr-only">Money history</caption>
                  <thead><tr><th>Date</th><th>What</th><th>Account</th><th className="num">Amount</th><th><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody>
                    {data.movements.slice(0, limit).map((m) => (
                      <tr key={m.id}>
                        <td className="k-date">{day(m.date)}</td>
                        <td className="k-what"><strong>{m.category}</strong>{m.description && <small className="muted">{m.description}</small>}</td>
                        <td className="k-cat">{m.account}</td>
                        <td className="num k-amt"><strong className={m.type === 'out' ? 'price error' : 'price success'}>{m.type === 'out' ? '−' : '+'}{amount(Number(m.amount))}</strong></td>
                        <td className="k-actions">
                          <button onClick={() => setOpen(m.transferId ? { kind: 'transfer', old: m } : { kind: 'movement', type: m.type, old: m })}>Edit</button>{' '}
                          <button className="danger" disabled={busy} onClick={() => window.confirm(m.transferId ? 'Delete this transfer on both accounts?' : 'Delete this record?') && void save(() => deleteMovement(m), 'Deleted.')}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.movements.length > limit && <button onClick={() => setLimit(limit + 50)}>Show more</button>}
          </section>
        </>
      )}
      {customizing && data && summary && (
        <Dialog title="Accounts and categories" onClose={() => setCustomizing(false)}>
          <Customize config={data.config} movements={data.movements} funds={summary.savings} taken={names} usual={usual} reload={reload} />
        </Dialog>
      )}
      {open && (
        <Dialog title={title} onClose={() => { clear(); setOpen(null); }}>
          <form className="stack" onSubmit={submit}>
            {fields}
            <Status message={message?.bad ? message : null} />
            <button className="primary" disabled={busy}>Save</button>
          </form>
        </Dialog>
      )}
    </>
  );
}
