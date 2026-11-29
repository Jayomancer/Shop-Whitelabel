import { useState } from 'react';
import { chime, desktopSupport, loadPrefs, savePrefs } from '../../ui/alerts';
import { TEST_EVENT } from '../../ui/OrderAlerts';

/** Choices for this device only. */
export function AlertCard() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [permission, setPermission] = useState(desktopSupport);

  function change(patch: Partial<typeof prefs>) {
    const next = { ...prefs, ...patch };
    setPrefs(next);
    savePrefs(next);
  }

  async function desktop(on: boolean) {
    if (!on) return change({ desktop: false });
    const answer = await Notification.requestPermission();
    setPermission(answer);
    change({ desktop: answer === 'granted' });
  }

  return (
    <section className="card">
      <h2>New-order alerts</h2>
      <p className="muted">The app checks for new online orders every 45 seconds while it is open. These choices are for this device only.</p>
      <label className="switch">
        <input
          type="checkbox"
          checked={prefs.sound}
          onChange={(e) => {
            change({ sound: e.target.checked });
            if (e.target.checked) chime();
          }}
        />
        Play a chime
      </label>
      <label className="switch">
        <input type="checkbox" checked={prefs.desktop && permission === 'granted'} disabled={permission === 'unsupported' || permission === 'denied'} onChange={(e) => void desktop(e.target.checked)} />
        Show a phone or desktop notification
      </label>
      {permission === 'denied' && <p className="muted">Notifications are blocked for this site. Allow them in your browser settings.</p>}
      {permission === 'unsupported' && <p className="muted">This browser does not support notifications.</p>}
      <button type="button" onClick={() => window.dispatchEvent(new Event(TEST_EVENT))}>Send a test alert</button>
    </section>
  );
}
