import { Fragment, useCallback, useEffect, useState } from 'react';
import shop from '@shop';
import { errorText } from '../core/format';
import { emptyHistory, record, step, type History } from '../core/history';
import { LANDING_TYPES, type Json } from '../core/page';
import { discardDraft, listVersions, loadPageConfig, publishPage, saveDraft, visitCounts, visitReach, type Version } from '../data/pages';
import { listProducts } from '../data/store';
import { LandingPanel, StorePanel } from '../design/Panels';
import { Landing } from '../store/Landing';
import { Store } from '../store/Store';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { useLoad } from '../ui/use-load';

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Unpublished edits are kept while moving between screens.
let kept: { email: string; base: Json; config: Json } | null = null;

export function Design() {
  const { flags, email, categories } = useApp();
  const history = flags.publishtools;
  const load = useCallback(async () => {
    const [live, versions, products] = await Promise.all([loadPageConfig(), history ? listVersions() : Promise.resolve<Version[]>([]), listProducts().catch(() => [])]);
    return { live, versions, products };
  }, [history]);
  const { data, error, reload } = useLoad(load);
  const visits = useLoad(useCallback(() => visitCounts(30), []));
  const reach = useLoad(useCallback(() => visitReach(30), []));
  const tabs = [flags.landing && 'landing', flags.storefront && 'store'].filter((t): t is 'landing' | 'store' => !!t);
  const [tab, setTab] = useState(tabs[0] ?? 'store');
  // `base` is the live version the editor started from; `config` is what is being edited.
  const [base, setBase] = useState<Json | null>(() => (kept?.email === email ? kept.base : null));
  const [config, setConfig] = useState<Json | null>(() => (kept?.email === email ? kept.config : null));
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedDraft, setSavedDraft] = useState<Json | null>(null);
  const [steps, setSteps] = useState<History<Json>>(emptyHistory);
  const change = (next: Json) => {
    setSteps((h) => record(h, config!, Date.now()));
    setConfig(next);
  };
  const walk = (back: boolean) => {
    const found = step(steps, config!, back);
    if (!found) return;
    setSteps(found.history);
    setConfig(found.value);
  };

  useEffect(() => {
    if (!data || base) return;
    setBase(data.live);
    setConfig(data.live);
  }, [data, base]);

  useEffect(() => {
    kept = base && config && !same(base, config) ? { email, base, config } : null;
  }, [email, base, config]);

  const draft = data?.versions.find((v) => v.kind === 'draft');
  const unsaved = !!config && !same(config, base) && !same(config, savedDraft);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsaved]);

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      const done = await action();
      if (done) setMessage({ text: done, bad: false });
      await reload();
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
    setBusy(false);
  }

  const publish = () =>
    run(async () => {
      const now = await loadPageConfig();
      const question = same(now, base)
        ? 'Publish these changes? Visitors see them right away, on the current live app too.'
        : 'The live page was changed somewhere else after you opened this screen. Publishing replaces those changes. Publish anyway?';
      if (!window.confirm(question)) return '';
      const published = await publishPage(config!, now, email, history);
      if (history && draft) await discardDraft();
      setBase(published);
      setConfig(published);
      setSteps(emptyHistory());
      return 'Published.';
    });

  const edit = (next: Json, note: string) => {
    if (unsaved && !window.confirm('Replace what you are editing? Unsaved changes will be lost.')) return;
    change(next);
    setMessage({ text: note, bad: false });
  };

  return (
    <>
      <Banner title="Page design">Edit what visitors see. Nothing changes for them until you publish.</Banner>
      {error && <p className="error" role="alert">{error} <button onClick={() => void reload()}>Try again</button></p>}
      {!config && !error && <p className="muted">Loading page settings…</p>}
      {!tabs.length && <p className="muted">Switch on the landing page or online store in Settings to design it.</p>}
      {config && tabs.length > 0 && (
        <>
          <div className="filters">
            {tabs.map((t) => <button key={t} className={tab === t ? 'primary' : ''} aria-pressed={tab === t} onClick={() => setTab(t)}>{t === 'landing' ? 'Landing page' : 'Store page'}</button>)}
            <span className="spacer" />
            {history && <button disabled={busy || !unsaved} onClick={() => void run(async () => { await saveDraft(config, email); setSavedDraft(config); return 'Draft saved. Visitors cannot see it.'; })}>Save draft</button>}
            <button disabled={busy || !steps.past.length} onClick={() => walk(true)}>Undo</button>
            <button disabled={busy || !steps.future.length} onClick={() => walk(false)}>Redo</button>
            <button disabled={busy || same(config, base)} onClick={() => edit(base!, 'All your edits were removed.')}>Discard edits</button>
            <button className="accent" disabled={busy || same(config, base)} onClick={() => void publish()}>Publish</button>
          </div>
          {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
          {draft && !same(config, draft.config) && (
            <p className="card">
              A draft saved {new Date(draft.createdAt).toLocaleString(shop.locale)} is waiting.
              <span className="row">
                <button onClick={() => { setSavedDraft(draft.config); edit(draft.config, 'Draft opened. Publish when ready.'); }}>Open draft</button>
                <button className="danger" onClick={() => window.confirm('Delete the saved draft?') && void run(async () => { await discardDraft(); setSavedDraft(null); return 'Draft deleted.'; })}>Delete draft</button>
              </span>
            </p>
          )}
          <div className="designer">
            <div className="stack">
              {tab === 'landing' ? <LandingPanel config={config} categories={categories} products={data?.products ?? []} onChange={change} /> : <StorePanel config={config} categories={categories} products={data?.products ?? []} onChange={change} />}
              {tab === 'landing' && visits.data && (
                <details className="card">
                  <summary>Visitors, last 30 days</summary>
                  <dl>
                    {([['view', 'Visits'], ['shop', 'Went to the shop'], ['messenger', 'Messenger taps'], ['call', 'Call taps'], ['directions', 'Directions taps']] as const).map(([key, label]) => (
                      <Fragment key={key}><dt>{label}</dt><dd>{visits.data![key]}</dd></Fragment>
                    ))}
                  </dl>
                  {reach.data && (
                    <div className="stack">
                      <strong>How far people scroll</strong>
                      {!reach.data.length && <p className="muted">No visits recorded yet. Counting starts once the landing page is live.</p>}
                      {reach.data.map((r) => (
                        <div key={r.type}>
                          <div className="row"><span>{LANDING_TYPES[r.type]?.label ?? r.type}</span><span>{r.count} ({r.percent}%)</span></div>
                          <meter min={0} max={100} value={r.percent} aria-label={`${r.percent}% of visitors`} />
                        </div>
                      ))}
                    </div>
                  )}
                </details>
              )}
              {history && (
                <details className="card">
                  <summary>Earlier versions</summary>
                  <div className="stack">
                    {!data?.versions.some((v) => v.kind === 'history') && <p className="muted">Versions appear here after you publish.</p>}
                    {data?.versions.filter((v) => v.kind === 'history').map((v) => (
                      <div className="row" key={v.id}>
                        <span>{new Date(v.createdAt).toLocaleString(shop.locale)} <small className="muted">{v.createdBy}</small></span>
                        <button onClick={() => edit(v.config, 'Earlier version opened. Publish to make it live.')}>Open</button>
                      </div>
                    ))}
                  </div>
                </details>
              )}
            </div>
            {/* The preview is for looking only; its links and buttons are switched off. */}
            <section className="preview" aria-label="Preview">
              <div inert>
                {tab === 'landing' ? <Landing config={config} products={data?.products ?? []} /> : <Store preview={config} extras={flags.storeextras} wishlist={flags.wishlist} changes={false} staff />}
              </div>
            </section>
          </div>
        </>
      )}
    </>
  );
}
