import { useState } from 'react';
import { errorText } from '../core/format';

/** Runs a save or delete: one at a time, with the result shown to the user. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);
  async function run(action: () => Promise<unknown>, done: string): Promise<boolean> {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      setMessage({ text: done, bad: false });
      return true;
    } catch (e) {
      setMessage({ text: errorText(e), bad: true });
      return false;
    } finally {
      setBusy(false);
    }
  }
  return { busy, message, run, clear: () => setMessage(null) };
}
