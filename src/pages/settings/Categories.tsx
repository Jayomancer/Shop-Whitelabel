import { useState, type FormEvent } from 'react';
import { loadCategorySettings, saveSettings } from '../../data/settings';
import { useApp } from '../../ui/app-context';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';

export function Categories() {
  const { reload: reloadApp } = useApp();
  const { data, error, reload } = useLoad(loadCategorySettings);
  const { busy, message, run } = useAction();

  async function save(values: Record<string, string>) {
    const ok = await run(() => saveSettings(values), 'Saved.');
    await Promise.all([reload(), reloadApp()]);
    return ok;
  }

  return (
    <>
      <Status message={message} error={error} loading={!data} onRetry={reload} />
      {data && (
        <>
          <ListEditor title="Product categories" items={data.inventory} busy={busy} usual={data.usualInventory} onSave={(list) => save({ invCategories: JSON.stringify(list) })} onUsual={(v) => save({ defaultInvCategory: v })} />
          <ListEditor title="Expense categories" items={data.expenses} busy={busy} usual={data.usualExpense} onSave={(list) => save({ expCategories: JSON.stringify(list) })} onUsual={(v) => save({ defaultExpCategory: v })} />
          <ListEditor
            title="Item code types"
            note="Optional. With a type such as AB, new items can be numbered AB-1, AB-2 and so on."
            items={data.skuTypes}
            busy={busy}
            upper
            onSave={(list) => save({ skuTypes: JSON.stringify(list) })}
          />
        </>
      )}
    </>
  );
}

interface Props {
  title: string;
  note?: string;
  items: string[];
  busy: boolean;
  upper?: boolean;
  /** Given for lists that have a usual choice. */
  usual?: string;
  onSave: (items: string[]) => Promise<boolean>;
  onUsual?: (value: string) => Promise<boolean>;
}

function ListEditor({ title, note, items, busy, upper, usual, onSave, onUsual }: Props) {
  const [name, setName] = useState('');
  // A list with a usual choice must keep at least one entry.
  const keepOne = !!onUsual;

  async function add(e: FormEvent) {
    e.preventDefault();
    const value = upper ? name.trim().toUpperCase() : name.trim();
    if (!value || items.some((i) => i.toLowerCase() === value.toLowerCase())) return;
    if (await onSave([...items, value].sort((a, b) => a.localeCompare(b)))) setName('');
  }

  return (
    <section className="card stack">
      <h2>{title}</h2>
      {note && <p className="muted">{note}</p>}
      <ul className="stack">
        {items.map((item) => (
          <li className="row" key={item}>
            <span>{item}</span>
            <button disabled={busy || (keepOne && items.length === 1)} onClick={() => window.confirm(`Remove ${item}? Records that use it keep it.`) && void onSave(items.filter((x) => x !== item))}>Remove</button>
          </li>
        ))}
      </ul>
      <form className="filters" onSubmit={add}>
        <input aria-label={`New entry in ${title}`} placeholder="Add new" maxLength={upper ? 10 : 60} value={name} onChange={(e) => setName(e.target.value)} />
        <button disabled={busy}>Add</button>
      </form>
      {onUsual && (
        <label>
          Chosen first on new entries
          <select disabled={busy} value={items.includes(usual ?? '') ? usual : ''} onChange={(e) => void onUsual(e.target.value)}>
            <option value="">The first in the list</option>
            {items.map((i) => <option key={i}>{i}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}
