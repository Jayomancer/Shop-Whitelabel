import { useState, type FormEvent } from 'react';
import shop from '@shop';
import { matches } from '../core/format';
import type { Item } from '../core/items';
import { linkStats, refCode, referralCsv, referralMessage, rewardState, rewardWarning, slowSkus, suggestCode, type ReferralLink } from '../core/referrals';
import { words } from '../core/wording';
import { listItems, listSales } from '../data/api';
import { loadPageConfig } from '../data/pages';
import { deletePayout, deleteReferral, loadReferrals, recordPayout, saveReferral, setReferralActive } from '../data/referrals';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { downloadCsv } from '../ui/download';
import { amount } from '../ui/money';
import { Stat, Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { showDate } from '../core/dates';
import { SearchBox } from '../ui/SearchBox';

async function load() {
  const [referrals, items, sales, config] = await Promise.all([loadReferrals(), listItems(), listSales(), loadPageConfig().catch(() => ({}))]);
  const added = new Map(referrals.added.map((a) => [a.sku, a.createdAt]));
  const slow = slowSkus(items.map((i) => ({ sku: i.sku, stock: i.stock, createdAt: added.get(i.sku) ?? '' })), sales, Date.now());
  return { ...referrals, inventory: items, slow, words: words(config, shop.name) };
}

const linkUrl = (code: string) => `${location.origin}/?ref=${code}`;
const SHOW = { all: 'All links', pay: 'To pay', active: 'Active', off: 'Off' } as const;
const SORTS = { balance: 'Most owed', pending: 'Most pending', orders: 'Most orders' } as const;

interface Draft {
  id: string | null;
  name: string;
  contact: string;
  note: string;
  code: string;
  rewards: Record<string, number>;
}

export function Referrals() {
  const { data, error, reload } = useLoad(load);
  const { busy, message, run, clear } = useAction();
  const [show, setShow] = useState<keyof typeof SHOW>('all');
  const [sort, setSort] = useState<keyof typeof SORTS>('balance');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const all = (data?.links ?? []).map((link) => ({ link, stats: linkStats(link.id, data!.conversions, data!.payouts, data!.orders) }));
  const shown = all
    .filter(({ link, stats }) => (show === 'pay' ? stats.balance > 0 : show === 'active' ? link.active : show === 'off' ? !link.active : true))
    .sort((a, b) => b.stats[sort] - a.stats[sort]);
  const sum = (key: 'balance' | 'pending' | 'paid' | 'orders') => all.reduce((n, x) => n + x.stats[key], 0);
  const open = all.find((x) => x.link.id === detail);

  async function act(action: () => Promise<unknown>, done: string) {
    const ok = await run(action, done);
    await reload();
    return ok;
  }
  const copy = (text: string, done: string) => void run(() => navigator.clipboard.writeText(text), done);

  function edit(link: ReferralLink) {
    clear();
    setDraft({
      id: link.id, name: link.name, contact: link.contact ?? '', note: link.note ?? '', code: link.code,
      rewards: Object.fromEntries(data!.items.filter((i) => i.linkId === link.id).map((i) => [i.sku, Number(i.reward)])),
    });
  }

  async function remove(link: ReferralLink, balance: number) {
    const warning = balance > 0 ? ` They are still owed ${amount(balance)}.` : '';
    if (!window.confirm(`Delete the link for ${link.name}? Its order and payout history is removed too.${warning}`)) return;
    await act(() => deleteReferral(link.id), 'Link deleted.');
  }

  return (
    <>
      <Banner title="Referrals">Give people their own shop link and pay them a reward when their orders are delivered.</Banner>
      <Status message={draft || open ? null : message} error={error} loading={!data} onRetry={reload} />
      {data && (
        <>
          <div className="grid stats compact-stats">
            <Stat label="To pay" value={amount(sum('balance'))} note="Delivered, not yet paid" />
            <Stat label="Pending" value={amount(sum('pending'))} note="Waiting for delivery" />
            <Stat label="Paid" value={amount(sum('paid'))} />
            <Stat label="Orders" value={String(sum('orders'))} />
          </div>
          <div className="filters">
            <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value as keyof typeof SHOW)}>
              {Object.entries(SHOW).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
            <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as keyof typeof SORTS)}>
              {Object.entries(SORTS).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
            </select>
            <button disabled={!data.conversions.length} onClick={() => downloadCsv('referrals', referralCsv(data.links, data.conversions, data.orders))}>Download</button>
            <button className="primary" onClick={() => { clear(); setDraft({ id: null, name: '', contact: '', note: '', code: '', rewards: {} }); }}>New referral link</button>
          </div>
          {!shown.length && <p className="muted">{all.length ? 'No links match.' : 'No referral links yet. Create one, pick the items and set the reward.'}</p>}
          <ul className="stack">
            {shown.map(({ link, stats }) => (
              <li className="card" key={link.id}>
                <div className="row">
                  <strong>{link.name} {!link.active && <span className="tag">Off</span>}</strong>
                  <span className="price">{amount(stats.balance)} to pay</span>
                </div>
                <small className="muted">{link.contact || 'No contact saved'}, {data.items.filter((i) => i.linkId === link.id).length} items, {stats.orders} orders. Pending {amount(stats.pending)}, paid {amount(stats.paid)}.</small>
                <code className="link">{linkUrl(link.code)}</code>
                <div className="filters">
                  <button onClick={() => copy(linkUrl(link.code), 'Link copied.')}>Copy link</button>
                  <button onClick={() => copy(referralMessage(link.name, linkUrl(link.code), data.words), 'Message copied.')}>Copy message</button>
                  <button onClick={() => { clear(); setDetail(link.id); }}>Orders and payouts</button>
                  <button onClick={() => edit(link)}>Edit</button>
                  <button disabled={busy} onClick={() => void act(() => setReferralActive(link.id, !link.active), link.active ? 'Link turned off.' : 'Link turned on.')}>{link.active ? 'Turn off' : 'Turn on'}</button>
                  <button className="danger" disabled={busy} onClick={() => void remove(link, stats.balance)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      {draft && data && (
        <Editor
          initial={draft}
          inventory={data.inventory}
          slow={data.slow}
          busy={busy}
          message={message}
          onClose={() => { clear(); setDraft(null); }}
          onSave={async (d) => {
            if (await act(() => saveReferral(d, d.rewards, d.id), 'Referral link saved.')) setDraft(null);
          }}
        />
      )}
      {open && data && (
        <Details
          link={open.link}
          stats={open.stats}
          data={data}
          busy={busy}
          message={message}
          act={act}
          onClose={() => { clear(); setDetail(null); }}
        />
      )}
    </>
  );
}

type Message = { text: string; bad: boolean } | null;

function Editor({ initial, inventory, slow, busy, message, onSave, onClose }: { initial: Draft; inventory: Item[]; slow: string[]; busy: boolean; message: Message; onSave: (d: Draft) => Promise<void>; onClose: () => void }) {
  const [d, setDraft] = useState(initial);
  const [reward, setReward] = useState(100);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [problem, setProblem] = useState('');
  const set = (patch: Partial<Draft>) => setDraft((v) => ({ ...v, ...patch }));
  const categories = [...new Set(inventory.map((i) => i.category).filter(Boolean))].sort();
  const picked = Object.keys(d.rewards);
  // Picked items come first so they are easy to review.
  const shown = inventory
    .filter((i) => (!category || i.category === category) && matches(query, i.name, i.sku))
    .sort((a, b) => Number(b.sku in d.rewards) - Number(a.sku in d.rewards));
  const add = (items: Item[]) => set({ rewards: { ...Object.fromEntries(items.map((i) => [i.sku, reward || 0])), ...d.rewards } });
  const toggle = (sku: string) => {
    const next = { ...d.rewards };
    if (sku in next) delete next[sku];
    else next[sku] = reward || 0;
    set({ rewards: next });
  };

  function submit(e: FormEvent) {
    e.preventDefault();
    const code = refCode(d.code || suggestCode(d.name));
    if (!code) return setProblem('The code needs 4 to 16 letters or numbers.');
    if (!picked.length) return setProblem('Pick at least one item.');
    if (Object.values(d.rewards).some((r) => !(r >= 0))) return setProblem('Enter a reward for every picked item.');
    setProblem('');
    void onSave({ ...d, code });
  }

  return (
    <Dialog title={d.id ? `Edit ${initial.name}` : 'New referral link'} onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="fields">
          <label>Name<input required maxLength={80} value={d.name} onChange={(e) => set({ name: e.target.value })} onBlur={() => !d.code && d.name.trim() && set({ code: suggestCode(d.name) })} /></label>
          <label>Contact<input maxLength={120} value={d.contact} onChange={(e) => set({ contact: e.target.value })} /></label>
          <label>Code<input maxLength={16} value={d.code} onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '') })} /></label>
        </div>
        <label>Note<input maxLength={300} value={d.note} onChange={(e) => set({ note: e.target.value })} /></label>
        <div className="fields">
          <label>Reward per item sold<input type="number" min="0" step="0.01" value={Number.isNaN(reward) ? '' : reward} onChange={(e) => setReward(e.target.valueAsNumber)} /></label>
          <button type="button" disabled={!picked.length || !(reward >= 0)} onClick={() => set({ rewards: Object.fromEntries(picked.map((sku) => [sku, reward])) })}>Use for all picked</button>
        </div>
        <div className="filters">
          <button type="button" onClick={() => add(inventory.filter((i) => slow.includes(i.sku)))}>Add slow movers ({slow.length})</button>
          <button type="button" onClick={() => add(inventory.filter((i) => i.stock >= 5))}>Add overstocked</button>
          <button type="button" onClick={() => add(inventory.filter((i) => i.stock > 0))}>Add all in stock</button>
          {category && <button type="button" onClick={() => add(inventory.filter((i) => i.category === category))}>Add this category</button>}
          <button type="button" disabled={!picked.length} onClick={() => set({ rewards: {} })}>Clear</button>
        </div>
        <div className="filters">
          <SearchBox label="Search items" placeholder="Search items" value={query} onChange={(text) => setQuery(text)} />
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        <strong>{picked.length} picked</strong>
        <ul className="stack picker">
          {shown.slice(0, 100).map((i) => {
            const on = i.sku in d.rewards;
            const warning = on ? rewardWarning(d.rewards[i.sku]!, Number(i.price), Number(i.costPrice)) : '';
            return (
              <li className="entry row" key={i.sku}>
                <label className="check"><input type="checkbox" checked={on} onChange={() => toggle(i.sku)} /><span>{i.name} <small className="muted">{amount(i.price)}, {i.stock} in stock</small></span></label>
                {on && <input className="short" type="number" min="0" step="0.01" aria-label={`Reward for ${i.name}`} value={Number.isNaN(d.rewards[i.sku]) ? '' : d.rewards[i.sku]} onChange={(e) => set({ rewards: { ...d.rewards, [i.sku]: e.target.valueAsNumber } })} />}
                {warning && <small className="error">{warning}</small>}
              </li>
            );
          })}
        </ul>
        {shown.length > 100 && <p className="muted">Search to see more items.</p>}
        {problem && <p className="error" role="alert">{problem}</p>}
        <Status message={message?.bad ? message : null} />
        <button className="primary" disabled={busy}>Save link</button>
      </form>
    </Dialog>
  );
}

function Details({ link, stats, data, busy, message, act, onClose }: {
  link: ReferralLink;
  stats: ReturnType<typeof linkStats>;
  data: Awaited<ReturnType<typeof load>>;
  busy: boolean;
  message: Message;
  act: (action: () => Promise<unknown>, done: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const { email } = useApp();
  const [pay, setPay] = useState(stats.balance || NaN);
  const [note, setNote] = useState('');
  const orders = new Map(data.orders.map((o) => [o.id, o]));
  const names = new Map(data.inventory.map((i) => [i.sku, i.name]));
  const conversions = data.conversions.filter((c) => c.linkId === link.id);
  const payouts = data.payouts.filter((p) => p.linkId === link.id);
  const date = showDate;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pay > stats.balance && !window.confirm(`That is more than the ${amount(stats.balance)} owed. Record it anyway?`)) return;
    if (await act(() => recordPayout(link.id, pay, note, email), 'Payout recorded.')) {
      setPay(NaN);
      setNote('');
    }
  }

  return (
    <Dialog title={link.name} onClose={onClose}>
      <div className="stack">
        <dl>
          <dt>Earned</dt><dd>{amount(stats.earned)}</dd>
          <dt>Paid</dt><dd>{amount(stats.paid)}</dd>
          <dt className="total">To pay</dt><dd className="total">{amount(stats.balance)}</dd>
          <dt>Pending</dt><dd>{amount(stats.pending)}</dd>
        </dl>
        <form className="stack" onSubmit={submit}>
          <div className="fields">
            <label>Amount paid<input type="number" required min="0.01" step="0.01" value={Number.isNaN(pay) ? '' : pay} onChange={(e) => setPay(e.target.valueAsNumber)} /></label>
            <label>Note<input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
          </div>
          <button className="primary" disabled={busy}>Record payout</button>
        </form>
        <Status message={message} />
        <h3>Payouts</h3>
        {!payouts.length && <p className="muted">Nothing paid yet.</p>}
        <ul className="stack">
          {payouts.map((p) => (
            <li className="entry row" key={p.id}>
              <span>{amount(Number(p.amount))}, {date(p.paidAt)} <small className="muted">{[p.note, p.createdBy].filter(Boolean).join(', ')}</small></span>
              <button disabled={busy} onClick={() => window.confirm('Remove this payout record?') && void act(() => deletePayout(p.id), 'Payout removed.')}>Remove</button>
            </li>
          ))}
        </ul>
        <h3>Orders</h3>
        {!conversions.length && <p className="muted">No orders from this link yet.</p>}
        <ul className="stack">
          {conversions.map((c) => (
            <li className="entry row" key={c.id}>
              <span>{c.qty} × {names.get(c.sku) ?? c.sku} <small className="muted">{c.orderNo}, {date(c.createdAt)}</small></span>
              <span><span className="tag">{rewardState(orders.get(c.orderId))}</span> {amount(Number(c.rewardTotal))}</span>
            </li>
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
