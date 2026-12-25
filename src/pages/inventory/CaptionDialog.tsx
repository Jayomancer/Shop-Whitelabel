import { useState } from 'react';
import { itemCaption } from '../../core/caption';
import { isDropped } from '../../core/automations';
import type { Item } from '../../core/items';
import { markPosted } from '../../data/automations';
import { Dialog } from '../../ui/Dialog';
import { amount } from '../../ui/money';
import { Status } from '../../ui/Status';

/** A Facebook caption to edit, copy and paste into a post. */
export function CaptionDialog({ item, onClose }: { item: Item; onClose: () => void }) {
  const [text, setText] = useState(() => itemCaption(item, amount(item.price), location.origin, isDropped(item) ? amount(item.oldPrice!) : ''));
  const [message, setMessage] = useState<{ text: string; bad: boolean } | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage({ text: 'Copied. Paste it in your Facebook post.', bad: false });
    } catch {
      return setMessage({ text: 'It could not be copied. Select the text and copy it yourself.', bad: true });
    }
    // Only used to pick other items next time, so a problem here is not shown.
    await markPosted(item.sku).catch(() => {});
  }

  return (
    <Dialog title="Facebook caption" onClose={onClose}>
      <div className="stack">
        <label>Caption for {item.name}<textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <button type="button" className="primary" onClick={() => void copy()}>Copy caption</button>
        <Status message={message} />
      </div>
    </Dialog>
  );
}
