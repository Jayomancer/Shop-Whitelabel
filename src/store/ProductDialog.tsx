import { useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import { related, type Product } from '../core/store';
import { notifyMe } from '../data/store';
import type { Words } from '../core/wording';
import { Dialog } from '../ui/Dialog';
import { amount } from '../ui/money';
import { ProductList } from './ProductList';
import { TradeForm } from './TradeForm';

interface Props {
  product: Product;
  inCart: number;
  wishlist: boolean;
  saved: boolean;
  trade: boolean;
  messenger: string;
  /** Shows "Ask about this item". */
  ask?: boolean;
  onSave: () => void;
  onAdd: () => void;
  onClose: () => void;
  words: Words;
  extras: boolean;
  products: Product[];
  onOpen: (sku: string) => void;
}

export function ProductDialog({ product, inCart, wishlist, saved, trade, messenger, ask, onSave, onAdd, onClose, words: w, extras, products, onOpen }: Props) {
  const [photo, setPhoto] = useState(0);
  const [contact, setContact] = useState('');
  const [trap, setTrap] = useState('');
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const soldOut = product.stock <= 0;
  const [offering, setOffering] = useState(false);
  const [asking, setAsking] = useState(false);
  const [zoom, setZoom] = useState<'' | 'fit' | 'full'>('');
  const suggested = extras ? related(product, products) : [];
  const url = product.photos[photo] ?? product.photos[0];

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

  /** Messenger cannot be filled in from a link, so the question is copied to paste there. */
  async function askSeller() {
    const text = `Hi! Is this still available? ${product.name}: ${location.origin}/share/${encodeURIComponent(product.sku)}`;
    window.open(messenger, '_blank', 'noopener');
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: 'Message copied. Paste it in Messenger.', bad: false });
    } catch {
      /* copying is not allowed here */
    }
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
    <>
    <Dialog title={product.name} onClose={onClose}>
      <div className="stack">
        {!url ? <div className="no-photo">No photo</div> : !extras ? <img className="hero-photo" src={url} alt={product.name} /> : (
          <button type="button" className="picture" aria-label="Zoom the picture" onClick={() => setZoom('fit')}><img className="hero-photo" src={url} alt={product.name} /></button>
        )}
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
        <div className="product-actions">
          {!soldOut && <button className="accent" disabled={inCart >= product.stock} onClick={onAdd}>{inCart >= product.stock ? 'All in your cart' : inCart ? `Add another (${inCart} in cart)` : 'Add to cart'}</button>}
          {wishlist && <button aria-pressed={saved} onClick={onSave}>{saved ? w('wishlist', 'saved') : w('wishlist', 'save')}</button>}
          <button onClick={() => void share()}>Share</button>
          {ask && messenger && <button onClick={() => void askSeller()}>Ask about this item</button>}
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
        {suggested.length > 0 && (
          <section className="stack">
            <h3>You may also like</h3>
            <ProductList products={suggested} onOpen={onOpen} />
          </section>
        )}
      </div>
    </Dialog>
    {zoom && url && (
      <Dialog title={product.name} onClose={() => setZoom('')}>
        <div className="zoom">
          <button type="button" className="picture" aria-label={zoom === 'fit' ? 'Zoom in' : 'Zoom out'} onClick={() => setZoom(zoom === 'fit' ? 'full' : 'fit')}>
            <img className={zoom} src={url} alt={product.name} />
          </button>
        </div>
        <p className="muted">Tap the picture to zoom {zoom === 'fit' ? 'in' : 'out'}.</p>
      </Dialog>
    )}
    </>
  );
}
