import { useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import type { Product } from '../core/store';
import { notifyMe } from '../data/store';
import type { Words } from '../core/wording';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { TradeForm } from './TradeForm';

interface Props {
  product: Product;
  inCart: number;
  wishlist: boolean;
  saved: boolean;
  trade: boolean;
  messenger: string;
  onSave: () => void;
  onAdd: () => void;
  onClose: () => void;
  words: Words;
}

export function ProductDialog({ product, inCart, wishlist, saved, trade, messenger, onSave, onAdd, onClose, words: w }: Props) {
  const [photo, setPhoto] = useState(0);
  const [contact, setContact] = useState('');
  const [trap, setTrap] = useState('');
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const soldOut = product.stock <= 0;
  const [offering, setOffering] = useState(false);
  const [asking, setAsking] = useState(false);

  async function askForNotice(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await notifyMe(product.sku, contact, trap);
      setMessage({ text: result.inStock ? 'Good news: it is already back in stock. Refresh the page.' : w('wishlist', 'nok'), bad: false });
    } catch (err) {
      setMessage({ text: errorText(err), bad: true });
    }
    setBusy(false);
  }

  async function share() {
    const url = `${location.origin}/share/${encodeURIComponent(product.sku)}`;
    try {
      if (navigator.share) await navigator.share({ title: product.name, url });
      else {
        await navigator.clipboard.writeText(url);
        setMessage({ text: 'Link copied.', bad: false });
      }
    } catch {
      /* sharing was closed */
    }
  }

  return (
    <Dialog title={product.name} onClose={onClose}>
      <div className="stack">
        {product.photos.length > 0 ? <img className="hero-photo" src={product.photos[photo] ?? product.photos[0]} alt={product.name} /> : <div className="no-photo">No photo</div>}
        {product.photos.length > 1 && (
          <div className="thumbs">
            {product.photos.map((url, i) => (
              <button key={url} aria-label={`Picture ${i + 1}`} aria-pressed={i === photo} onClick={() => setPhoto(i)}><img src={url} alt="" /></button>
            ))}
          </div>
        )}
        <div className="row">
          <span className="price">{amount(product.price)}</span>
          <span className="muted">{soldOut ? 'Sold out' : `${product.stock} in stock`}</span>
        </div>
        <p className="muted">{[product.category, product.condition, product.sku].filter(Boolean).join(', ')}</p>
        {product.description && <p className="description">{product.description}</p>}
        <div className="row">
          {!soldOut && <button className="accent" disabled={inCart >= product.stock} onClick={onAdd}>{inCart >= product.stock ? 'All in your cart' : inCart ? `Add another (${inCart} in cart)` : 'Add to cart'}</button>}
          {wishlist && <button aria-pressed={saved} onClick={onSave}>{saved ? w('wishlist', 'saved') : w('wishlist', 'save')}</button>}
          <button onClick={() => void share()}>Share</button>
          {trade && <button aria-expanded={offering} onClick={() => setOffering(!offering)}>{w('trade', 'btn')}</button>}
        </div>
        {offering && <TradeForm product={product} messenger={messenger} words={w} />}
        {soldOut && wishlist && !asking && <button className="primary" onClick={() => setAsking(true)}>{w('wishlist', 'notify')}</button>}
        {soldOut && wishlist && asking && (
          <form className="entry stack" onSubmit={askForNotice}>
            <h3>{w('wishlist', 'ntitle')}</h3>
            <label>{w('wishlist', 'nintro')}<input required maxLength={160} placeholder="Email or mobile number" value={contact} onChange={(e) => setContact(e.target.value)} /></label>
            <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={trap} onChange={(e) => setTrap(e.target.value)} />
            <button className="primary" disabled={busy}>{busy ? 'Saving…' : w('wishlist', 'nbtn')}</button>
          </form>
        )}
        {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      </div>
    </Dialog>
  );
}
