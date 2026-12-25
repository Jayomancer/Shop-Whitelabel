import { useState } from 'react';
import shop from '@shop';
import { FEATURES, type FeatureKey } from '../../core/features';
import { FEATURE_GROUPS } from '../../core/feature-groups';
import { errorText } from '../../core/format';
import { saveFlag } from '../../data/api';
import { staffRequest } from '../../data/orders';
import { useApp } from '../../ui/app-context';

const SWATCHES = [
  ['primary', 'Main'],
  ['primaryDark', 'Dark'],
  ['secondary', 'Highlight'],
  ['accent', 'Accent'],
  ['soft', 'Background'],
] as const;

export function ShopTab() {
  const { flags, isSuperadmin, email, reload } = useApp();
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [alert, setAlert] = useState('');
  const [find, setFind] = useState('');
  const search = find.trim().toLowerCase();

  async function testAlert() {
    try {
      setAlert(await staffRequest('/api/test-alert'));
    } catch (e) {
      setAlert(errorText(e));
    }
  }

  async function toggle(key: FeatureKey, on: boolean) {
    if (!window.confirm(`Turn ${FEATURES[key].label} ${on ? 'on' : 'off'}? This also changes the current live app.`)) return;
    setBusy(true);
    try {
      await saveFlag(key, on, email);
      await reload();
      setMessage({ text: `${FEATURES[key].label} is now ${on ? 'on' : 'off'}.`, bad: false });
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="settings-body">
      <div className="settings-pair">
        <section className="card">
          <h2>Branding</h2>
          <div className="brand-preview">
            <img src={shop.logo} alt="" />
            <div>
              <strong>{shop.name}</strong>
              <p className="muted">{shop.tagline}</p>
            </div>
          </div>
          <div className="swatches">
            {SWATCHES.map(([key, label]) => (
              <figure key={key}>
                <span style={{ background: shop.theme[key] }} />
                <figcaption>{label}<br />{shop.theme[key]}</figcaption>
              </figure>
            ))}
          </div>
          <p className="muted">These come from the shop's settings file and change when the app is published.</p>
        </section>
        {flags.alerts && (
          <section className="card">
            <h2>Email alerts</h2>
            <p className="muted">Emails you when a new order arrives. It needs an email service set up in Vercel.</p>
            <button onClick={() => void testAlert()}>Send a test email</button>
            {alert && <p role="status">{alert}</p>}
          </section>
        )}
      </div>
      {isSuperadmin && (
        <section className="card">
          <div className="switch-head">
            <div>
              <h2>Features</h2>
              <p className="muted">Turn parts of the app on or off. These are shared with the current live app, so a change here changes it too.</p>
            </div>
            <input type="search" aria-label="Find a feature" placeholder="Find a feature" value={find} onChange={(e) => setFind(e.target.value)} />
          </div>
          {message && <p className={message.bad ? 'error' : 'success'} role="status">{message.text}</p>}
          {FEATURE_GROUPS.map((group) => {
            const shown = group.keys.filter((key) => !search || FEATURES[key].label.toLowerCase().includes(search));
            if (!shown.length) return null;
            const on = group.keys.filter((key) => flags[key]).length;
            return (
              <details key={group.name} className="switch-group" open={!!search || undefined}>
                <summary>
                  <strong>{group.name}</strong>
                  <span className="muted">{on} of {group.keys.length} on</span>
                </summary>
                <p className="muted">{group.note}</p>
                <div className="switch-list">
                  {shown.map((key) => (
                    <label key={key} className="switch">
                      <input type="checkbox" checked={flags[key]} disabled={busy} onChange={(e) => void toggle(key, e.target.checked)} />
                      {FEATURES[key].label}
                    </label>
                  ))}
                </div>
              </details>
            );
          })}
        </section>
      )}
    </div>
  );
}
