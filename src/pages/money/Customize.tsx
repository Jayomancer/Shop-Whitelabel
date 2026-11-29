import { useState, type FormEvent } from 'react';
import { accountUse, CASH, moveAccount, NAME_LIMIT, nameProblem, readMoneyConfig, type MoneyConfig } from '../../core/money-config';
import { renameAccount, renameCategory, saveMoneyConfig } from '../../data/finance';
import type { Fund, Movement } from '../../core/finance';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';

interface Props {
  config: MoneyConfig;
  movements: Movement[];
  funds: (Fund & { total: number; usual: boolean })[];
  /** Every account name in use, including ones only found on old records. */
  taken: string[];
  usual: string;
  reload: () => Promise<void>;
}

/** One name that can be renamed in place. */
function Row({ name, note, busy, onRename, children }: { name: string; note?: string; busy: boolean; onRename?: (next: string) => Promise<boolean>; children?: React.ReactNode }) {
  const [text, setText] = useState<string | null>(null);
  if (text === null) {
    return (
      <li className="entry row">
        <span>{name} {note && <small className="muted">{note}</small>}</span>
        <span className="actions">
          {children}
          {onRename && <button type="button" disabled={busy} onClick={() => setText(name)}>Rename</button>}
        </span>
      </li>
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (text!.trim() === name || (await onRename!(text!.trim()))) setText(null);
  }
  return (
    <li className="entry">
      <form className="filters" onSubmit={submit}>
        <input aria-label={`New name for ${name}`} autoFocus required maxLength={NAME_LIMIT} value={text} onChange={(e) => setText(e.target.value)} />
        <button className="primary" disabled={busy}>Save name</button>
        <button type="button" onClick={() => setText(null)}>Cancel</button>
      </form>
    </li>
  );
}

function AddForm({ label, busy, onAdd }: { label: string; busy: boolean; onAdd: (name: string) => Promise<boolean> }) {
  const [text, setText] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await onAdd(text.trim())) setText('');
  }
  return (
    <form className="filters" onSubmit={submit}>
      <input aria-label={label} placeholder={label} required maxLength={NAME_LIMIT} value={text} onChange={(e) => setText(e.target.value)} />
      <button disabled={busy}>Add</button>
    </form>
  );
}

export function Customize({ config, movements, funds, taken, usual, reload }: Props) {
  const { busy, message, run } = useAction();

  async function apply(action: () => Promise<void>, done: string) {
    const ok = await run(action, done);
    await reload();
    return ok;
  }
  const change = (next: (c: MoneyConfig) => MoneyConfig, done: string) => apply(() => saveMoneyConfig(next), done);
  /** Runs the action only when the name can be used. */
  const named = (name: string, others: string[], action: () => Promise<void>, done: string) => {
    const problem = nameProblem(name, others);
    return apply(problem ? () => Promise.reject(new Error(problem)) : action, done);
  };
  const without = (list: string[], name: string) => list.filter((x) => x !== name);

  return (
    <div className="stack">
      <p className="muted">Renaming also updates your old records. {CASH} always stays.</p>
      <Status message={message} />
      <h2>Accounts</h2>
      <ul className="stack">
        {config.accounts.map((a, i) => {
          const used = accountUse(a, movements, funds);
          const fixed = a === CASH;
          const move = (by: -1 | 1) => void change((c) => ({ ...c, accounts: moveAccount(c.accounts, c.accounts.indexOf(a), by) }), 'Order saved.');
          return (
            <Row
              key={a}
              name={a}
              busy={busy}
              note={fixed ? 'Always kept' : used ? `${used} ${used === 1 ? 'record' : 'records'}` : undefined}
              onRename={fixed ? undefined : (next) => named(next, without(taken, a), () => renameAccount(a, next, a === usual), 'Account renamed.')}
            >
              {!fixed && (
                <>
                  <button type="button" aria-label={`Move ${a} up`} disabled={busy || i <= 1} onClick={() => move(-1)}>↑</button>
                  <button type="button" aria-label={`Move ${a} down`} disabled={busy || i === config.accounts.length - 1} onClick={() => move(1)}>↓</button>
                  <button
                    type="button"
                    className="danger"
                    disabled={busy || used > 0}
                    onClick={() => window.confirm(`Remove the account ${a}?`) && void change((c) => ({ ...c, accounts: without(c.accounts, a) }), 'Account removed.')}
                  >
                    Remove
                  </button>
                </>
              )}
            </Row>
          );
        })}
      </ul>
      <p className="muted">An account can be removed only when no record uses it.</p>
      <AddForm label="New account" busy={busy} onAdd={(name) => named(name, taken, () => saveMoneyConfig((c) => ({ ...c, accounts: [...c.accounts, name] })), 'Account added.')} />
      <h2>Categories</h2>
      <ul className="stack">
        {config.cats.map((c) => (
          <Row key={c} name={c} busy={busy} onRename={(next) => named(next, without(config.cats, c), () => renameCategory(c, next), 'Category renamed.')}>
            <button
              type="button"
              className="danger"
              disabled={busy || config.cats.length === 1}
              onClick={() => window.confirm(`Remove ${c} from the list? Old records keep this name.`) && void change((x) => ({ ...x, cats: without(x.cats, c) }), 'Category removed.')}
            >
              Remove
            </button>
          </Row>
        ))}
      </ul>
      <AddForm label="New category" busy={busy} onAdd={(name) => named(name, config.cats, () => saveMoneyConfig((c) => ({ ...c, cats: [...c.cats, name] })), 'Category added.')} />
      <button type="button" disabled={busy} onClick={() => window.confirm('Reset categories to the usual list? Your accounts are kept.') && void change((c) => ({ ...c, cats: readMoneyConfig(null, c.accounts).cats }), 'Categories reset.')}>
        Reset categories
      </button>
    </div>
  );
}
