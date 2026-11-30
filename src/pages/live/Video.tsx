import { useState, type FormEvent } from 'react';
import { FACEBOOK_URL, type LiveSettings } from '../../core/live';
import { saveLiveSettings } from '../../data/live';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';

/** Shows a Facebook live video and page posts on the public pages. */
export function Video({ initial, reload }: { initial: LiveSettings; reload: () => Promise<void> }) {
  const [draft, setDraft] = useState(initial);
  const { busy, message, run } = useAction();
  const set = (patch: Partial<LiveSettings>) => setDraft((d) => ({ ...d, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const url = draft.url.trim();
    await run(async () => {
      if (url && !FACEBOOK_URL.test(url)) throw new Error('Paste a Facebook link that starts with https://');
      if (draft.on && !url) throw new Error('Paste the link of your live video first.');
      await saveLiveSettings({ ...draft, url });
      await reload();
    }, draft.on ? 'Saved. The Live button now shows on your public pages.' : 'Saved.');
  }

  return (
    <form className="card" onSubmit={submit}>
      <label>Facebook Live video link<input type="url" maxLength={500} placeholder="https://www.facebook.com/..." value={draft.url} onChange={(e) => set({ url: e.target.value })} /></label>
      <label>Button text<input maxLength={80} placeholder="LIVE NOW — tap to watch" value={draft.title} onChange={(e) => set({ title: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={draft.on} onChange={(e) => set({ on: e.target.checked })} />Show the Live button to visitors now</label>
      <label className="check"><input type="checkbox" checked={draft.feed} onChange={(e) => set({ feed: e.target.checked })} />Show your Facebook page posts on the home page</label>
      <small className="muted">The posts use the Facebook link set under Page design. These changes are published right away.</small>
      <Status message={message} />
      <button className="primary" disabled={busy}>Save</button>
    </form>
  );
}
