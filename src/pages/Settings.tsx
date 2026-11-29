import { useState, type FormEvent } from 'react';
import { Banner } from '../components/Banner';
import { saveBrand, saveFlag } from '../lib/api';
import { useApp } from '../lib/app-context';
import type { Brand } from '../lib/brand';
import { FEATURES, FEATURE_KEYS, type FeatureKey } from '../lib/features';
import { errorText } from '../lib/use-load';

export function Settings() {
  const { brand, flags, role, reload } = useApp();
  const [form, setForm] = useState<Brand>(brand);
  const [categories, setCategories] = useState(brand.categories.join(', '));
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Brand>(key: K, value: Brand[K]) => setForm((prev) => ({ ...prev, [key]: value }));

  async function run(action: () => Promise<void>, done: string) {
    setBusy(true);
    try {
      await action();
      await reload();
      setMessage({ text: done, bad: false });
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const list = [...new Set(categories.split(',').map((c) => c.trim()).filter(Boolean))];
    void run(() => saveBrand({ ...form, categories: list.length ? list : ['General'] }), 'Shop settings saved.');
  }

  const text = (label: string, key: 'shopName' | 'tagline' | 'logoUrl' | 'currency' | 'locale' | 'invoicePrefix', props: object = {}) => (
    <label>{label}<input value={form[key]} onChange={(e) => set(key, e.target.value)} {...props} /></label>
  );

  return (
    <section className="stack">
      <Banner icon="⚙️" title="Settings" subtitle="Branding and features" />
      {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
      <form className="card stack" onSubmit={submit}>
        <h2>Branding</h2>
        <div className="grid">
          {text('Shop name', 'shopName', { required: true })}
          {text('Tagline', 'tagline')}
          {text('Logo link', 'logoUrl', { type: 'url', placeholder: 'https://' })}
          <label>Main color<input type="color" value={form.primaryColor} onChange={(e) => set('primaryColor', e.target.value)} /></label>
          <label>Accent color<input type="color" value={form.accentColor} onChange={(e) => set('accentColor', e.target.value)} /></label>
          <label>Low stock warning at<input type="number" min="0" step="1" required value={form.lowStockAt} onChange={(e) => set('lowStockAt', Number(e.target.value))} /></label>
          {text('Currency code', 'currency', { required: true, pattern: '[A-Z]{3}' })}
          {text('Number format (locale)', 'locale', { required: true })}
          {text('Invoice prefix', 'invoicePrefix', { required: true, pattern: '[A-Za-z0-9]{1,8}' })}
          <label>Default consignor share %<input type="number" min="0" max="100" required value={form.defaultConsignPercent} onChange={(e) => set('defaultConsignPercent', Number(e.target.value))} /></label>
        </div>
        <label>Item categories (separate with commas)<input value={categories} onChange={(e) => setCategories(e.target.value)} /></label>
        <div className="row start"><button className="primary" disabled={busy}>Save branding</button></div>
      </form>

      {role === 'superadmin' && (
        <div className="card stack">
          <h2>Feature switches</h2>
          <p className="muted">Only the superadmin sees this.</p>
          {FEATURE_KEYS.map((key: FeatureKey) => (
            <label key={key} className="switch">
              <input type="checkbox" checked={flags[key]} disabled={busy} onChange={(e) => { const on = e.target.checked; void run(() => saveFlag(key, on), `${FEATURES[key].label} is now ${on ? 'on' : 'off'}.`); }} />
              <span><strong>{FEATURES[key].label}</strong><small className="muted">{FEATURES[key].help}</small></span>
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
