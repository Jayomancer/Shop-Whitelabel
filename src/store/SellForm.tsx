import { useState, type FormEvent } from 'react';
import { errorText } from '../core/format';
import shop from '@shop';
import { CONDITIONS } from '../core/items';
import { SELL_PHOTOS, SELL_STEPS, SELL_TURNAROUND, sellProblem, sellTerms, termsText } from '../core/sell';
import { submitSellRequest } from '../data/sell';
import { currencySymbol } from '../ui/money';
import { shrinkImage } from '../ui/shrink-image';

const EMPTY = { item: '', category: '', condition: '', asking: '', details: '', name: '', phone: '', facebook: '' };

/** A visitor asks the shop to sell an item for them. No sign-in is needed. */
export function SellForm({ categories, onDone }: { categories: string[]; onDone: () => void }) {
  const [fields, setFields] = useState(EMPTY);
  const choices = [...new Set([...categories, 'Other'])];
  const [photos, setPhotos] = useState<string[]>([]);
  const [trap, setTrap] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const field = (key: keyof typeof EMPTY) => ({ value: fields[key], onChange: (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value })) });

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setProblem('');
    try {
      const added: string[] = [];
      for (const file of [...files].slice(0, SELL_PHOTOS - photos.length)) added.push(await shrinkImage(file));
      setPhotos((now) => [...now, ...added].slice(0, SELL_PHOTOS));
    } catch (e) {
      setProblem(errorText(e));
    }
    setBusy(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const request = { ...fields, asking: Number(fields.asking) || 0, photos, agreed, terms: termsText(shop.name), honeypot: trap };
    const wrong = sellProblem(request);
    if (wrong) return setProblem(wrong);
    setBusy(true);
    setProblem('');
    try {
      await submitSellRequest(request);
      setSent(true);
    } catch (err) {
      setProblem(errorText(err));
    }
    setBusy(false);
  }

  if (sent) {
    return (
      <div className="stack" role="status">
        <img className="sell-logo" src={shop.logo} alt={shop.name} />
        <h3>Request sent</h3>
        <p>Thank you, {fields.name.trim()}. We will review your item and contact you within {SELL_TURNAROUND}.</p>
        <Steps />
        <button className="primary" onClick={onDone}>Back to the shop</button>
      </div>
    );
  }
  return (
    <form className="stack" onSubmit={submit}>
      <div className="sell-intro">
        <img className="sell-logo" src={shop.logo} alt={shop.name} />
        <p>Let {shop.name} sell your item for you.</p>
      </div>
      <h3>How it works</h3>
      <Steps />
      <h3>Your item</h3>
      <label>What is the item?<input required maxLength={120} {...field('item')} /></label>
      <div className="fields">
        <label>
          Category
          <select required {...field('category')}>
            <option value="" disabled>Choose one</option>
            {choices.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label>
          Condition
          <select required {...field('condition')}>
            <option value="" disabled>Choose one</option>
            {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
      </div>
      <label>How much do you want to receive? ({currencySymbol})<input required type="number" min="1" step="0.01" inputMode="decimal" {...field('asking')} /></label>
      <label>Details (optional)<textarea rows={3} maxLength={1000} placeholder="Age, what is included, any damage" {...field('details')} /></label>
      {photos.length < SELL_PHOTOS && <label>Photos (up to {SELL_PHOTOS})<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={(e) => { void addPhotos(e.target.files); e.target.value = ''; }} /></label>}
      {photos.length > 0 && (
        <ul className="photos">
          {photos.map((url, i) => (
            <li key={i}>
              <img src={url} alt={`Photo ${i + 1}`} />
              <button type="button" onClick={() => setPhotos(photos.filter((_, x) => x !== i))}>Remove</button>
            </li>
          ))}
        </ul>
      )}
      <h3>Your contact details</h3>
      <label>Your name<input required maxLength={80} autoComplete="name" {...field('name')} /></label>
      <div className="fields">
        <label>Phone<input type="tel" maxLength={30} autoComplete="tel" {...field('phone')} /></label>
        <label>Facebook name or link<input maxLength={200} {...field('facebook')} /></label>
      </div>
      <h3>Selling terms</h3>
      <ol className="sell-terms" tabIndex={0} aria-label="Selling terms">
        {sellTerms(shop.name).map((term) => <li key={term}>{term}</li>)}
      </ol>
      <label className="check sell-agree"><input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />I have read and agree to the selling terms.</label>
      <input className="trap" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={trap} onChange={(e) => setTrap(e.target.value)} />
      {problem && <p className="error" role="alert">{problem}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : 'Send request'}</button>
    </form>
  );
}

function Steps() {
  return (
    <ol className="sell-steps">
      {SELL_STEPS.map((step) => (
        <li key={step.title}>
          <strong>{step.title}</strong>
          <span>{step.text}</span>
        </li>
      ))}
    </ol>
  );
}
