import { useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import type { Product } from '../core/store';
import { notifyMe } from '../data/store';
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
}

export function ProductDialog({ product, inCart, wishlist, saved, trade, messenger, onSave, onAdd, onClose }: Props) {
  const [photo, setPhoto] = useState(0);
  const [contact, setContact] = useState('');
  const [trap, setTrap] = useState('');
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const soldOut = product.stock <= 0;
  const [offering, setOffering] = useState(false);

  async function askForNotice(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const result = await notifyMe(product.sku, contact, trap);
      setMessage({ text: result.inStock ? 'Good news: it is already back in stock. Refresh the page.' : 'Saved. We will tell you when it is back.', bad: false });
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
          {wishlist && <button aria-pressed={saved} onClick={onSave}>{saved ? '♥ Saved' : '♡ Save'}</button>}
          <button onClick={() => void share()}>Share</button>
          {trade && <button aria-expanded={offering} onClick={() => setOffering(!offering)}>Offer a trade</button>}
        </div>
        {offering && <TradeForm product={product} messenger={messenger} />}
        {soldOut && wishlist && (
          <form className="stack" onSubmit={askForNotice}>
            <label>Tell me when it is back (email or mobile number)<input required maxLength={160} value={contact} onChange={(e) => setContact(e.target.value)} /></label>
            <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={trap} onChange={(e) => setTrap(e.target.value)} />
            <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Tell me'}</button>
          </form>
        )}
        {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      </div>
    </Dialog>
  );
}
