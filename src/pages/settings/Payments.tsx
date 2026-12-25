import { useState, type FormEvent } from 'react';
import { emptyMethod, MAX_METHODS, storePayment, type PayMethod, type PayNotes } from '../../core/payment';
import { loadPageConfig } from '../../data/pages';
import { loadInvoiceSettings, savePayment, saveSettings, type InvoiceSettings } from '../../data/settings';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { useLoad } from '../../ui/use-load';

async function load() {
  const [settings, config] = await Promise.all([loadInvoiceSettings(), loadPageConfig()]);
  return { settings, payment: storePayment(config) };
}

export function Payments() {
  const { data, error, reload } = useLoad(load);
  return (
    <>
      <Status error={error} loading={!data} onRetry={reload} />
      {data && (
        <>
          <Business initial={data.settings} />
          <Methods
            // Shops that only filled in the checkout list start from it.
            initial={data.settings.methods.length ? data.settings.methods : data.payment.methods.map((m) => ({ ...emptyMethod(), label: m.label, number: m.details }))}
            notes={data.payment}
          />
        </>
      )}
    </>
  );
}

function Business({ initial }: { initial: InvoiceSettings }) {
  const [form, setForm] = useState({ phone: initial.phone, address: initial.address, disclaimer: initial.disclaimer });
  const { busy, message, run } = useAction();
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(() => saveSettings({ businessPhone: form.phone.trim(), businessAddress: form.address.trim(), invoiceDisclaimer: form.disclaimer }), 'Receipt details saved.');
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>On your receipts</h2>
      <div className="fields">
        <label>Business phone<input maxLength={60} value={form.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
        <label>Business address<input maxLength={200} value={form.address} onChange={(e) => set({ address: e.target.value })} /></label>
      </div>
      <label>Note at the bottom of unpaid receipts<textarea rows={4} maxLength={2000} placeholder="For example, how long you hold a reserved item" value={form.disclaimer} onChange={(e) => set({ disclaimer: e.target.value })} /></label>
      <Status message={message} />
      <button className="primary" disabled={busy}>Save receipt details</button>
    </form>
  );
}

function Methods({ initial, notes: saved }: { initial: PayMethod[]; notes: PayNotes }) {
  const [methods, setMethods] = useState(() => Array.from({ length: Math.max(MAX_METHODS, initial.length) }, (_, i) => initial[i] ?? emptyMethod()));
  const [notes, setNotes] = useState<PayNotes>({ intro: saved.intro, shipping: saved.shipping, pickup: saved.pickup, proof: saved.proof });
  const { busy, message, run } = useAction();
  // Starts with the rows in use plus one empty one; more can be added up to the limit.
  const [rows, setRows] = useState(() => Math.min(methods.length, Math.max(1, initial.filter((m) => m.label || m.name || m.number).length + 1)));
  const set = (index: number, patch: Partial<PayMethod>) => setMethods((all) => all.map((m, i) => (i === index ? { ...m, ...patch } : m)));
  const note = (key: keyof PayNotes, label: string, max: number, hint: string) => (
    <label>{label}<textarea rows={2} maxLength={max} placeholder={hint} value={notes[key]} onChange={(e) => setNotes((n) => ({ ...n, [key]: e.target.value }))} /></label>
  );

  function submit(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      if (methods.some((m) => !m.label.trim() && (m.name.trim() || m.number.trim()))) throw new Error('Give every payment method a name, such as the bank or wallet.');
      await savePayment(methods, notes);
    }, 'Saved. Receipts and checkout now show this.');
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Payment methods</h2>
      <p className="muted">Shown on unpaid receipts and to shoppers at checkout. Saving publishes it right away, on the current live app too. Leave a row empty to skip it.</p>
      {methods.slice(0, rows).map((m, i) => (
        <fieldset className="fields entry" key={i}>
          <label>Method {i + 1}<input maxLength={40} placeholder="Bank or wallet" value={m.label} onChange={(e) => set(i, { label: e.target.value })} /></label>
          <label>Account name<input maxLength={80} value={m.name} onChange={(e) => set(i, { name: e.target.value })} /></label>
          <label>Account or mobile number<input maxLength={100} value={m.number} onChange={(e) => set(i, { number: e.target.value })} /></label>
        </fieldset>
      ))}
      {rows < methods.length && <button type="button" onClick={() => setRows((n) => n + 1)}>Add another method</button>}
      <h3>Notes at checkout (optional)</h3>
      {note('intro', 'Short introduction', 300, 'After we confirm your order, send payment to:')}
      {note('shipping', 'Shipping', 400, 'The shipping fee is confirmed after we receive your address.')}
      {note('pickup', 'Pick-up', 300, 'Where and when orders can be picked up')}
      {note('proof', 'After paying', 300, 'Send a screenshot of your payment and your order number.')}
      <Status message={message} />
      <button className="primary" disabled={busy}>Save payment methods</button>
    </form>
  );
}
