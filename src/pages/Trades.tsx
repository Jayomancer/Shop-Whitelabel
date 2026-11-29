import { useCallback, useEffect, useState } from 'react';
import shop from '@shop';
import { facebookLink, isRepeat, TRADE_STATUSES, tradeReplies, waitingDays, type Trade, type TradeStatus } from '../core/trade';
import { words, type Words } from '../core/wording';
import { loadPageConfig } from '../data/pages';
import { deleteTrade, listTrades, photoLinks, updateTrade } from '../data/trade';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';

const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const when = (value: string) => new Date(value).toLocaleString(shop.locale, { dateStyle: 'medium', timeStyle: 'short' });

// Replies fall back to the standard wording if the page settings cannot be read.
const loadSettings = () => loadPageConfig().catch(() => ({}));

export function Trades() {
  const { data, error, reload } = useLoad(listTrades);
  const page = useLoad(loadSettings);
  const w = words(page.data ?? {}, shop.name);
  const [tab, setTab] = useState<TradeStatus | 'all'>('new');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => void reload(), 60000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const all = data ?? [];
  const inTab = (t: Trade, key: typeof tab) => (key === 'all' ? t.status !== 'archived' : t.status === key);
  const shown = all.filter((t) => inTab(t, tab));
  const selected = all.find((t) => t.id === open);

  return (
    <>
      <Banner title="Trade offers">Offers sent from your shop. Contact the person, then accept or decline.</Banner>
      <div className="filters" role="group" aria-label="Status">
        {(['new', 'contacted', 'accepted', 'completed', 'declined', 'archived', 'all'] as const).map((key) => (
          <button key={key} className={tab === key ? 'primary' : ''} aria-pressed={tab === key} onClick={() => setTab(key)}>{title(key)} ({all.filter((t) => inTab(t, key)).length})</button>
        ))}
      </div>
      <Status error={error} loading={!data} onRetry={reload} />
      {data && !shown.length && <p className="muted">No offers here.</p>}
      <ul className="stack">
        {shown.map((t) => {
          const days = waitingDays(t, Date.now());
          return (
            <li className="card invoice" key={t.id}>
              <div>
                <strong>{t.name}</strong>
                <small className="muted">For {t.itemName || t.sku}, {when(t.createdAt)}</small>
                <small className="clamp">{t.offer}</small>
              </div>
              {days > 0 && <span className="tag ready">Waiting {days} {days === 1 ? 'day' : 'days'}</span>}
              {isRepeat(t, all) && <span className="tag">Repeat offer</span>}
              <span className="tag">{title(t.status)}</span>
              <button onClick={() => setOpen(t.id)}>Open</button>
            </li>
          );
        })}
      </ul>
      {selected && <Offer key={selected.id} words={w} trade={selected} reload={reload} onClose={() => setOpen(null)} />}
    </>
  );
}

function Offer({ trade: t, words: w, reload, onClose }: { trade: Trade; words: Words; reload: () => Promise<void>; onClose: () => void }) {
  const { busy, message, run } = useAction();
  const paths = (t.images ?? []).join('\n');
  const loadPhotos = useCallback(() => photoLinks(paths ? paths.split('\n') : []), [paths]);
  const photos = useLoad(loadPhotos);
  const [note, setNote] = useState(t.note ?? '');
  const [topup, setTopup] = useState(t.topup === null ? '' : String(t.topup));
  const phone = (t.phone ?? '').replace(/[^\d+]/g, '');
  const facebook = facebookLink(t.facebook);
  const price = Number(t.itemPrice) || 0;
  const value = Number(t.offerValue) || 0;

  async function act(action: () => Promise<unknown>, done: string) {
    const ok = await run(action, done);
    await reload();
    return ok;
  }

  const setStatus = (status: TradeStatus) => {
    if (status === 'completed' && !window.confirm('Mark as completed? Remember to update your inventory for the traded items.')) return;
    const now = new Date().toISOString();
    void act(
      () => updateTrade(t.id, {
        status,
        ...(status === 'contacted' ? { contacted_at: now } : {}),
        ...(['accepted', 'completed', 'declined'].includes(status) ? { decided_at: now } : {}),
        ...(status === 'accepted' ? { topup: topup.trim() === '' ? null : Number(topup) || 0 } : {}),
      }),
      status === 'completed' ? 'Completed. Update your inventory for the traded items.' : `Marked ${status}.`,
    );
  };

  async function copy(key: string, text: string) {
    await act(async () => {
      await navigator.clipboard.writeText(text);
      if (key === 'hello' && t.status === 'new') await updateTrade(t.id, { status: 'contacted', contacted_at: new Date().toISOString() });
    }, 'Message copied.');
  }

  async function remove() {
    if (!window.confirm('Delete this offer and its photos? This cannot be undone.')) return;
    if (await act(() => deleteTrade(t), 'Offer deleted.')) onClose();
  }

  return (
    <Dialog title={`Offer from ${t.name}`} onClose={onClose}>
      <div className="stack">
        <p className="muted">For {t.itemName || t.sku} ({t.sku}), sent {when(t.createdAt)}</p>
        <p className="description">{t.offer}</p>
        {photos.error && <p className="error">Photos could not be loaded.</p>}
        <div className="photos">
          {photos.data?.map((url, i) => <a key={url} href={url} target="_blank" rel="noopener noreferrer"><img className="thumb" src={url} alt={`Photo ${i + 1}`} /></a>)}
        </div>
        <dl>
          <dt>Item price</dt><dd>{amount(price)}</dd>
          <dt>Their estimate</dt><dd>{value ? amount(value) : 'Not given'}</dd>
          {value > 0 && <><dt>Difference</dt><dd>{amount(price - value)}</dd></>}
        </dl>
        <div className="row">
          {phone && <span><a href={`tel:${phone}`}>{t.phone}</a> <a href={`sms:${phone}?body=${encodeURIComponent(tradeReplies(t, w)[0]!.text)}`}>Send text</a></span>}
          {t.facebook && (facebook ? <a href={facebook} target="_blank" rel="noopener noreferrer">Open Facebook</a> : <span>Facebook: {t.facebook}</span>)}
        </div>
        <div className="filters">
          {tradeReplies(t, w).map((r) => <button key={r.key} disabled={busy} onClick={() => void copy(r.key, r.text)}>Copy: {r.label}</button>)}
        </div>
        <div className="fields">
          <label>Status
            <select value={t.status} disabled={busy} onChange={(e) => setStatus(e.target.value as TradeStatus)}>
              {TRADE_STATUSES.map((s) => <option key={s} value={s}>{title(s)}</option>)}
            </select>
          </label>
          <label>Top-up they pay (if accepted)<input type="number" min="0" step="0.01" value={topup} onChange={(e) => setTopup(e.target.value)} /></label>
        </div>
        <label>Private note<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        <Status message={message} />
        <div className="actions">
          <button className="danger" disabled={busy} onClick={() => void remove()}>Delete</button>
          <button className="primary" disabled={busy} onClick={() => void act(() => updateTrade(t.id, { admin_note: note.trim(), topup: topup.trim() === '' ? null : Number(topup) || 0 }), 'Saved.')}>Save note</button>
        </div>
      </div>
    </Dialog>
  );
}
