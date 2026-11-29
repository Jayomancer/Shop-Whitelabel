import { useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import type { Product } from '../core/store';
import { tradeProblem } from '../core/trade';
import type { Words } from '../core/wording';
import { submitTrade } from '../data/store';
import { shrinkImage } from '../ui/shrink-image';

let lastSent = 0;

export function TradeForm({ product, messenger, words: w }: { product: Product; messenger: string; words: Words }) {
  const [fields, setFields] = useState({ name: '', phone: '', facebook: '', offer: '', value: '' });
  const [images, setImages] = useState<string[]>([]);
  const [trap, setTrap] = useState('');
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const set = (key: keyof typeof fields, value: string) => setFields((f) => ({ ...f, [key]: value }));

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setMessage(null);
    try {
      const added: string[] = [];
      for (const file of [...files].slice(0, 3 - images.length)) added.push(await shrinkImage(file));
      setImages((now) => [...now, ...added].slice(0, 3));
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    }
    setBusy(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const offer = { ...fields, sku: product.sku, value: Number(fields.value) || 0, images, honeypot: trap };
    const problem = tradeProblem(offer) || (Date.now() - lastSent < 60000 ? 'Please wait a minute before sending another offer.' : '');
    if (problem) return setMessage({ text: problem, bad: true });
    setBusy(true);
    setMessage(null);
    try {
      await submitTrade(offer);
      lastSent = Date.now();
      setSent(true);
    } catch (err) {
      setMessage({ text: errorText(err), bad: true });
    }
    setBusy(false);
  }

  async function openMessenger() {
    const text = `Hi! I would like to offer a trade for ${product.name}: ${location.origin}/share/${encodeURIComponent(product.sku)}`;
    window.open(messenger, '_blank', 'noopener');
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: 'Message copied. Paste it in Messenger.', bad: false });
    } catch {
      /* copying is not allowed here */
    }
  }

  if (sent) {
    return (
      <div className="entry stack" role="status">
        <h3>{w('trade', 'okTitle')}</h3>
        <p>{w('trade', 'okBody', { name: fields.name.trim() })}</p>
      </div>
    );
  }
  return (
    <form className="entry stack" onSubmit={submit}>
      <h3>{w('trade', 'title')}</h3>
      <p>{w('trade', 'intro')}</p>
      <label>Your name<input required maxLength={80} value={fields.name} onChange={(e) => set('name', e.target.value)} /></label>
      <div className="fields">
        <label>Phone<input type="tel" maxLength={30} value={fields.phone} onChange={(e) => set('phone', e.target.value)} /></label>
        <label>Facebook name or link<input maxLength={200} value={fields.facebook} onChange={(e) => set('facebook', e.target.value)} /></label>
      </div>
      <label>What will you trade?<textarea required rows={3} maxLength={1000} value={fields.offer} onChange={(e) => set('offer', e.target.value)} /></label>
      <label>What you think it is worth (optional)<input type="number" min="0" step="0.01" value={fields.value} onChange={(e) => set('value', e.target.value)} /></label>
      {images.length < 3 && <label>Photos (up to 3)<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} /></label>}
      {images.length > 0 && (
        <ul className="photos">
          {images.map((url, i) => (
            <li key={i}>
              <img src={url} alt={`Photo ${i + 1}`} />
              <button type="button" onClick={() => setImages(images.filter((_, x) => x !== i))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={trap} onChange={(e) => setTrap(e.target.value)} />
      {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : w('trade', 'send')}</button>
      {messenger && (
        <>
          <p className="muted">{w('trade', 'or')}</p>
          <button type="button" onClick={() => void openMessenger()}>{w('trade', 'msgr')}</button>
        </>
      )}
    </form>
  );
}
