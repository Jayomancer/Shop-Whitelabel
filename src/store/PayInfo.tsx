import { useState } from 'react';
import type { StorePayment } from '../core/payment';

/** How to pay, at checkout (before sending) and on the order-sent screen (after). */
export function PayInfo({ payment, sent }: { payment: StorePayment; sent: boolean }) {
  const [copied, setCopied] = useState('');
  const { methods, intro, shipping, pickup, proof } = payment;
  const empty = !methods.length && !intro && !shipping && !pickup;
  if (empty) return sent ? <p>We'll message you the payment details after we confirm your order.</p> : null;
  const fallback = sent ? 'After we confirm your order, send payment to:' : 'No payment is taken now. After we confirm your order, pay using one of these:';
  return (
    <section className="entry stack">
      <h3>{sent ? 'Next step: payment' : "How you'll pay"}</h3>
      {(intro || methods.length > 0) && <p>{intro || fallback}</p>}
      {methods.length > 0 && (
        <ul className="stack">
          {methods.map((m, i) => (
            <li className="row" key={i}>
              <span><strong>{m.label}</strong> {m.details}</span>
              {sent && m.details && (
                <button type="button" onClick={() => void navigator.clipboard?.writeText(m.details).then(() => setCopied(m.label), () => undefined)}>
                  {copied === m.label ? 'Copied' : 'Copy'}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {shipping && <p><strong>Shipping:</strong> {shipping}</p>}
      {pickup && <p><strong>Pick-up:</strong> {pickup}</p>}
      {sent && proof && <p><strong>After paying:</strong> {proof}</p>}
    </section>
  );
}
