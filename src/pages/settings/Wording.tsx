import { useState, type FormEvent } from 'react';
import shop from '@shop';
import type { Json } from '../../core/page';
import { obj } from '../../core/page';
import { cleanCopy, defaultWord, WORD_GROUPS, WORDING, type WordField, type WordGroup } from '../../core/wording';
import { loadPageConfig } from '../../data/pages';
import { updatePageConfig } from '../../data/settings';
import { useApp } from '../../ui/app-context';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';

const load = async () => cleanCopy((await loadPageConfig()).copy, shop.name);

export function Wording() {
  const { flags } = useApp();
  const { data, error, reload } = useLoad(load);
  const groups = WORD_GROUPS.filter(([, , flag]) => flags[flag]);
  return (
    <>
      <p className="muted">Change what shoppers read, or the messages you send. An empty box uses the standard text shown in grey. Saving publishes right away, on the current live app too.</p>
      <Status error={error} loading={!data} onRetry={reload} />
      {!groups.length && <p className="muted">Switch on the online store, trade offers, wishlist or referrals to reword them.</p>}
      {data && groups.map(([group, title]) => <Group key={group} group={group} title={title} initial={obj(data[group])} />)}
    </>
  );
}

function Group({ group, title, initial }: { group: WordGroup; title: string; initial: Json }) {
  const [draft, setDraft] = useState<Json>(initial);
  const { busy, message, run } = useAction();
  const fields = Object.entries(WORDING[group] as Record<string, WordField>);

  function save(next: Json, done: string) {
    void run(async () => {
      const cleaned = obj(cleanCopy({ [group]: next }, shop.name)[group]);
      await updatePageConfig((config) => ({ ...config, copy: cleanCopy({ ...obj(config.copy), [group]: cleaned }, shop.name) }));
      setDraft(cleaned);
    }, done);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    save(draft, 'Saved.');
  }

  return (
    <details className="card">
      <summary>{title}{Object.keys(initial).length > 0 && ' (changed)'}</summary>
      <form className="stack" onSubmit={submit}>
        {fields.map(([key, [label, , max, long]]) => {
          const props = { maxLength: max, placeholder: defaultWord(group, key, shop.name), value: String(draft[key] ?? ''), onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value })) };
          return <label key={key}>{label}{long ? <textarea rows={3} {...props} /> : <input {...props} />}</label>;
        })}
        <Status message={message} />
        <div className="row">
          <button className="primary" disabled={busy}>Save text</button>
          <button type="button" disabled={busy} onClick={() => window.confirm('Go back to the standard text for this part?') && save({}, 'Standard text restored.')}>Use standard text</button>
        </div>
      </form>
    </details>
  );
}
