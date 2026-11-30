import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import shop from '@shop';
import { showDateTime } from '../core/dates';
import { itemCategories } from '../core/inventory-view';
import { pictureFile, SELL_STATUSES, sellItemValues, sellReplies, type SellRequest, type SellStatus } from '../core/sell';
import { listItems } from '../data/api';
import { facebookLink } from '../core/trade';
import { deleteSellRequest, listSellRequests, sellPhotos, updateSellRequest } from '../data/sell';
import { useApp } from '../ui/app-context';
import { Banner } from '../ui/Banner';
import { Dialog } from '../ui/Dialog';
import { MenuIcon } from '../ui/MenuIcon';
import { amount } from '../ui/money';
import { Status } from '../ui/Status';
import { useAction } from '../ui/use-action';
import { useLoad } from '../ui/use-load';
import { ItemForm } from './ItemForm';

const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function SellRequests() {
  const { flags } = useApp();
  const { data, error, reload } = useLoad(listSellRequests);
  const [tab, setTab] = useState<SellStatus | 'all'>('new');
  const [open, setOpen] = useState<string | null>(null);
  const share = useAction();
  useEffect(() => {
    const timer = window.setInterval(() => void reload(), 60000);
    return () => window.clearInterval(timer);
  }, [reload]);

  const all = data ?? [];
  const shown = all.filter((r) => tab === 'all' || r.status === tab);
  const selected = all.find((r) => r.id === open);

  return (
    <>
      <Banner
        title="Sell requests"
        actions={flags.storefront && <button type="button" className="button with-icon" onClick={() => void share.run(() => navigator.clipboard.writeText(`${location.origin}/store?sell=1`), 'Link copied. Send it to anyone who wants you to sell an item.')}><MenuIcon name="/sell-requests" />Copy form link</button>}
      >
        People asking you to sell an item for them.
      </Banner>
      <Status message={share.message} />
      {!flags.storefront && <p className="muted">The online store is switched off, so visitors cannot send requests.</p>}
      <div className="status-chips" role="group" aria-label="Status">
        {(['new', 'contacted', 'accepted', 'declined', 'all'] as const).map((key) => (
          <button type="button" key={key} aria-pressed={tab === key} onClick={() => setTab(key)}>{title(key)}<span>{all.filter((r) => key === 'all' || r.status === key).length}</span></button>
        ))}
      </div>
      <Status error={error} loading={!data} onRetry={reload} />
      {data && !shown.length && (
        <div className="card sales-none">
          <strong>{all.length ? 'No requests here.' : 'No requests yet.'}</strong>
          {!all.length && <small className="muted">Visitors tap "Sell with us" on your online store.</small>}
        </div>
      )}
      <ul className="stack">
        {shown.map((r) => (
          <li className="card invoice" key={r.id}>
            <div>
              <strong>{r.item}</strong>
              <small className="muted">From {r.name}, {showDateTime(r.createdAt)}</small>
              {r.details && <small className="clamp">{r.details}</small>}
            </div>
            <span className="price">{amount(Number(r.asking))}</span>
            <span className={r.status === 'new' ? 'tag ready' : 'tag'}>{r.movedSku ? 'In inventory' : r.removedSku ? 'Item deleted' : title(r.status)}</span>
            <button type="button" onClick={() => setOpen(r.id)}>Open</button>
          </li>
        ))}
      </ul>
      {selected && <Request key={selected.id} request={selected} reload={reload} onClose={() => setOpen(null)} />}
    </>
  );
}

function Request({ request: r, reload, onClose }: { request: SellRequest; reload: () => Promise<void>; onClose: () => void }) {
  const { busy, message, run } = useAction();
  const loadPhotos = useCallback(() => sellPhotos(r.id), [r.id]);
  const photos = useLoad(loadPhotos);
  const [note, setNote] = useState(r.note ?? '');
  const [moving, setMoving] = useState(false);
  const phone = (r.phone ?? '').replace(/[^\d+]/g, '');
  const facebook = facebookLink(r.facebook);
  const replies = sellReplies(r, shop.name);

  async function act(action: () => Promise<unknown>, done: string) {
    const ok = await run(action, done);
    await reload();
    return ok;
  }

  async function remove() {
    if (!window.confirm('Delete this request and its photos? This cannot be undone.')) return;
    if (await act(() => deleteSellRequest(r.id), 'Request deleted.')) onClose();
  }

  /** Accepting leads straight to the details the shop still has to fill in. */
  async function accept() {
    if (r.status !== 'accepted' && !(await act(() => updateSellRequest(r.id, { status: 'accepted' }), 'Request accepted.'))) return;
    setMoving(true);
  }

  if (moving && photos.data) {
    return (
      <MoveForm
        request={r}
        photos={photos.data}
        onClose={() => setMoving(false)}
        onMoved={(sku, added) => {
          setMoving(false);
          void act(() => updateSellRequest(r.id, { status: 'accepted', moved_sku: sku, removed_sku: '' }), added);
        }}
      />
    );
  }

  return (
    <Dialog title={`${r.item}, from ${r.name}`} onClose={onClose}>
      <div className="stack">
        <p className="muted">Sent {showDateTime(r.createdAt)}</p>
        {photos.error && <p className="error">Photos could not be loaded.</p>}
        {!!photos.data?.length && <div className="photos">{photos.data.map((url, i) => <img key={i} className="sell-photo" src={url} alt={`Photo ${i + 1}`} />)}</div>}
        <dl>
          <dt>They want to receive</dt><dd>{amount(Number(r.asking))}</dd>
          <dt>Category</dt><dd>{r.category || 'Not given'}</dd>
          <dt>Condition</dt><dd>{r.condition || 'Not given'}</dd>
        </dl>
        {r.details && <p className="description">{r.details}</p>}
        {r.agreedAt ? (
          <details>
            <summary>Agreed to the selling terms, {showDateTime(r.agreedAt)}</summary>
            <p className="agreed-terms">{r.agreedTerms}</p>
          </details>
        ) : (
          <p className="muted">Sent before the selling terms were added, so no agreement is recorded.</p>
        )}
        <div className="row">
          {phone && <span><a href={`tel:${phone}`}>{r.phone}</a> <a href={`sms:${phone}?body=${encodeURIComponent(replies[0]!.text)}`}>Send text</a></span>}
          {r.facebook && (facebook ? <a href={facebook} target="_blank" rel="noopener noreferrer">Open Facebook</a> : <span>Facebook: {r.facebook}</span>)}
        </div>
        <div className="filters">
          {replies.map((reply) => <button type="button" key={reply.key} disabled={busy} onClick={() => void act(() => navigator.clipboard.writeText(reply.text), 'Message copied.')}>Copy: {reply.label}</button>)}
        </div>
        <label>Status
          <select value={r.status} disabled={busy || !!r.movedSku} onChange={(e) => { const status = e.target.value as SellStatus; if (status === 'accepted') void accept(); else void act(() => updateSellRequest(r.id, { status }), `Marked ${status}.`); }}>
            {SELL_STATUSES.map((s) => <option key={s} value={s}>{title(s)}</option>)}
          </select>
        </label>
        <label>Private note<textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {r.movedSku ? (
          <p className="success">Added to inventory as {r.movedSku}. <Link to="/inventory">Open Inventory</Link></p>
        ) : (
          <>
            {r.removedSku && <p className="hint warn" role="status">{r.removedSku} was deleted from inventory. You can move this request there again.</p>}
            <button type="button" className="accent" disabled={busy || !photos.data} onClick={() => void accept()}>{r.removedSku ? 'Move to inventory again' : r.status === 'accepted' ? 'Fill in details and move to inventory' : 'Accept request'}</button>
          </>
        )}
        <Status message={message} />
        <div className="actions">
          <button type="button" className="danger" disabled={busy} onClick={() => void remove()}>Delete</button>
          <button type="button" disabled={busy} onClick={() => void act(() => updateSellRequest(r.id, { admin_note: note.trim() }), 'Saved.')}>Save note</button>
        </div>
      </div>
    </Dialog>
  );
}

/** The item form, filled in from the request. Saving it adds the item to inventory. */
function MoveForm({ request: r, photos, onClose, onMoved }: { request: SellRequest; photos: string[]; onClose: () => void; onMoved: (sku: string, message: string) => void }) {
  const { categories } = useApp();
  const { data: items, error, reload } = useLoad(listItems);
  const all = [...new Set([...categories, ...(items ?? []).flatMap(itemCategories)])].filter(Boolean);
  const [files] = useState(() => photos.map((url, i) => pictureFile(url, `photo-${i + 1}`)));
  if (!items) {
    return (
      <Dialog title="Move to inventory" onClose={onClose}>
        <Status error={error} loading={!error} onRetry={reload} />
      </Dialog>
    );
  }
  return (
    <ItemForm
      item={null}
      items={items}
      categories={all}
      onClose={onClose}
      onSaved={(message, skus) => onMoved(skus[0]!, message)}
      start={{
        values: sellItemValues(r, all),
        files,
        title: 'Move to inventory',
        note: `${r.name} wants to receive ${amount(Number(r.asking))}, filled in as Cost. Move it once you have received and inspected the item. Set your selling price and check the other details.`,
        saveLabel: 'Move to inventory',
      }}
    />
  );
}
