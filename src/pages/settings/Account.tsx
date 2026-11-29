import { useState, type FormEvent } from 'react';
import { changePassword } from '../../data/settings';
import { useApp } from '../../ui/app-context';
import { Status } from '../../ui/Status';
import { useAction } from '../../ui/use-action';
import { AlertCard } from './AlertCard';

const EMPTY = { current: '', next: '', again: '' };

export function Account() {
  const { email, flags } = useApp();
  const [form, setForm] = useState(EMPTY);
  const { busy, message, run } = useAction();
  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const ok = await run(async () => {
      if (form.next.length < 8) throw new Error('The new password needs at least 8 characters.');
      if (form.next !== form.again) throw new Error('The two new passwords do not match.');
      await changePassword(form.current, form.next);
    }, 'Password changed.');
    if (ok) setForm(EMPTY);
  }

  return (
    <>
      {flags.sales && flags.orderalerts && <AlertCard />}
      <form className="card stack" onSubmit={submit}>
        <h2>Change password</h2>
        <p className="muted">Signed in as {email}.</p>
        <label>Current password<input type="password" autoComplete="current-password" required value={form.current} onChange={(e) => set({ current: e.target.value })} /></label>
        <label>New password (8 characters or more)<input type="password" autoComplete="new-password" required value={form.next} onChange={(e) => set({ next: e.target.value })} /></label>
        <label>New password again<input type="password" autoComplete="new-password" required value={form.again} onChange={(e) => set({ again: e.target.value })} /></label>
        <Status message={message} />
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Change password'}</button>
      </form>
    </>
  );
}
