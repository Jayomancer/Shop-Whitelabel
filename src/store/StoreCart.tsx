import { useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import { cartLines, checkoutProblem, savedDetails, setQuantity, type CartRow, type Checkout, type Product } from '../core/store';
import { listProducts, submitOrder } from '../data/store';
import type { StorePayment } from '../core/payment';
import type { Words } from '../core/wording';
import { Dialog } from '../ui/Dialog';
import { PayInfo } from './PayInfo';
import { referralCode } from './use-referral';
import { amount } from '../ui/money';

const EMPTY: Checkout = { name: '', phone: '', email: '', address: '', notes: '' };
const ORDER_KEY = 'shop_order_key';
// The same saved details as the current store.
const DETAILS = 'jt_store_customer_v1';

function readDetails() {
  try {
    return savedDetails(localStorage.getItem(DETAILS));
  } catch {
    return null;
  }
}
function keepDetails({ name, phone, email, address }: Checkout, keep: boolean) {
  try {
    if (keep) localStorage.setItem(DETAILS, JSON.stringify({ name, phone, email, address }));
    else localStorage.removeItem(DETAILS);
  } catch {
    /* private browsing: nothing is kept */
  }
}

/** The same key is sent again if a submit is retried, so one order is never created twice. */
function orderKey(): string {
  try {
    const saved = sessionStorage.getItem(ORDER_KEY);
    if (saved) return saved;
    const next = crypto.randomUUID();
    sessionStorage.setItem(ORDER_KEY, next);
    return next;
  } catch {
    return crypto.randomUUID();
  }
}

interface Props {
  cart: CartRow[];
  products: Product[];
  onCart: (cart: CartRow[]) => void;
  onProducts: (products: Product[]) => void;
  onClose: () => void;
  words: Words;
  payment: StorePayment;
  onTrack: () => void;
  /** Offer to keep the visitor's details on this device. */
  remember: boolean;
}

export function StoreCart({ cart, products, onCart, onProducts, onClose, words: w, payment, onTrack, remember }: Props) {
  const [step, setStep] = useState<'cart' | 'checkout'>('cart');
  const [kept] = useState(() => (remember ? readDetails() : null));
  const [details, setDetails] = useState<Checkout>(() => ({ ...EMPTY, ...kept }));
  const [keep, setKeep] = useState(!!kept);
  const [recap, setRecap] = useState<{ text: string; total: number }[]>([]);
  const [trap, setTrap] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState('');
  const lines = cartLines(cart, products);
  const total = lines.reduce((sum, l) => sum + l.total, 0);
  const set = (key: keyof Checkout, value: string) => setDetails((d) => ({ ...d, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const problem = checkoutProblem(details);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    try {
      const result = await submitOrder(details, lines.map((l) => ({ sku: l.product.sku, quantity: l.quantity })), orderKey(), trap, referralCode());
      try {
        sessionStorage.removeItem(ORDER_KEY);
      } catch {
        /* nothing saved */
      }
      if (remember) keepDetails(details, keep);
      setRecap(lines.map((l) => ({ text: `${l.quantity} × ${l.product.name}`, total: l.total })));
      setSent(result.order_no);
      onCart([]);
      void listProducts().then(onProducts, () => undefined);
    } catch (err) {
      setError(errorText(err));
      // Show today's stock, which may be why the order was refused.
      void listProducts().then(onProducts, () => undefined);
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <Dialog title={w('sent', 'title')} onClose={onClose}>
        <div className="stack">
          <p>{w('sent', 'body')}</p>
          <p className="total">Order number: {sent}</p>
          <button onClick={() => void navigator.clipboard?.writeText(sent)}>Copy order number</button>
          <ul className="stack">
            {recap.map((l, i) => <li className="row" key={i}><span>{l.text}</span><span>{amount(l.total)}</span></li>)}
            <li className="row total"><span>Total</span><span>{amount(recap.reduce((n, l) => n + l.total, 0))}</span></li>
          </ul>
          <PayInfo payment={payment} sent />
          <p className="muted">Save your order number. Use Track order with your phone number to check on it.</p>
          <button onClick={onTrack}>Track my order</button>
          <button className="primary" onClick={onClose}>{w('sent', 'button')}</button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={step === 'cart' ? 'Your cart' : 'Checkout'} onClose={onClose}>
      {!lines.length ? (
        <p className="muted">Your cart is empty. Add an item to get started.</p>
      ) : step === 'cart' ? (
        <div className="stack">
          <ul>
            {lines.map(({ product, quantity, total }) => (
              <li className="cart-row" key={product.sku}>
                {product.photos[0] ? <img src={product.photos[0]} alt="" /> : <span />}
                <div>
                  <strong>{product.name}</strong>
                  <div className="qty">
                    <button aria-label={`One less ${product.name}`} onClick={() => onCart(setQuantity(cart, product, quantity - 1))}>−</button>
                    <span>{quantity}</span>
                    <button aria-label={`One more ${product.name}`} disabled={quantity >= product.stock} onClick={() => onCart(setQuantity(cart, product, quantity + 1))}>+</button>
                    <button onClick={() => onCart(setQuantity(cart, product, 0))}>Remove</button>
                  </div>
                </div>
                <span className="price">{amount(total)}</span>
              </li>
            ))}
          </ul>
          <p className="total">Total: {amount(total)}</p>
          <button className="accent" onClick={() => setStep('checkout')}>Check out</button>
        </div>
      ) : (
        <form className="stack" onSubmit={submit}>
          <label>Full name<input autoComplete="name" maxLength={120} required value={details.name} onChange={(e) => set('name', e.target.value)} /></label>
          <label>Phone number<input type="tel" autoComplete="tel" maxLength={40} required value={details.phone} onChange={(e) => set('phone', e.target.value)} /></label>
          <label>Email (optional)<input type="email" autoComplete="email" maxLength={160} value={details.email} onChange={(e) => set('email', e.target.value)} /></label>
          <label>Delivery address<textarea autoComplete="street-address" rows={3} maxLength={500} required value={details.address} onChange={(e) => set('address', e.target.value)} /></label>
          <label>Order notes (optional)<textarea rows={2} maxLength={500} value={details.notes} onChange={(e) => set('notes', e.target.value)} /></label>
          {remember && <label className="check"><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />Remember my details on this device for next time</label>}
          {/* Hidden from people; automated spam tends to fill it in. */}
          <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={trap} onChange={(e) => setTrap(e.target.value)} />
          <ul className="stack">
            {lines.map((l) => (
              <li className="row" key={l.product.sku}><span>{l.quantity} × {l.product.name}</span><span>{amount(l.total)}</span></li>
            ))}
          </ul>
          <p className="total">Total: {amount(total)}</p>
          <PayInfo payment={payment} sent={false} />
          <section>
            <h3>{w('how', 'title')}</h3>
            <ol>
              <li>{w('how', 's1')}</li>
              <li>{w('how', 's2')}</li>
              <li>{w('how', 's3')}</li>
            </ol>
          </section>
          <p className="muted">This sends an order request. No payment is collected now.</p>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="row">
            <button type="button" onClick={() => setStep('cart')}>Back to cart</button>
            <button className="accent" disabled={busy}>{busy ? 'Sending…' : 'Send order'}</button>
          </div>
        </form>
      )}
    </Dialog>
  );
}
