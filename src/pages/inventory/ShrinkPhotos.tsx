import { useState } from 'react';
import { errorText } from '../../core/format';
import type { Item } from '../../core/items';
import { BIG_PHOTO, ownPhotos, worthIt } from '../../core/photo-shrink';
import { photoStorageStart, replacePhoto, uploadPhoto } from '../../data/api';
import { Dialog } from '../../ui/Dialog';

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

/** Makes large pictures that were uploaded earlier load faster. The originals are kept. */
export function ShrinkPhotos({ items, onClose, onDone }: { items: Item[]; onClose: () => void; onDone: () => void }) {
  const photos = ownPhotos(items, photoStorageStart());
  const [progress, setProgress] = useState('');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [stop] = useState({ asked: false });

  async function start() {
    setBusy(true);
    setProblems([]);
    stop.asked = false;
    let changed = 0;
    let saved = 0;
    for (const [index, photo] of photos.entries()) {
      if (stop.asked) break;
      setProgress(`Checking ${index + 1} of ${photos.length}…`);
      try {
        const response = await fetch(photo.url);
        if (!response.ok) throw new Error('could not be downloaded');
        const blob = await response.blob();
        if (blob.size <= BIG_PHOTO || blob.type === 'image/gif') continue;
        const copy = await uploadPhoto(new File([blob], photo.sku, { type: blob.type }), photo.sku);
        const size = (await (await fetch(copy)).blob()).size;
        if (!worthIt(blob.size, size)) continue;
        await replacePhoto(photo.sku, photo.url, copy);
        changed++;
        saved += blob.size - size;
      } catch (e) {
        setProblems((p) => [...p, `${photo.sku}: ${errorText(e)}`]);
      }
    }
    setProgress(`${stop.asked ? 'Stopped.' : 'Finished.'} ${changed} ${changed === 1 ? 'picture' : 'pictures'} made smaller, ${mb(saved)} less to load.`);
    setBusy(false);
    if (changed) onDone();
  }

  return (
    <Dialog title="Shrink large photos" onClose={() => { stop.asked = true; onClose(); }}>
      <div className="stack">
        <p>Pictures over 500 KB get a smaller copy, so the store loads faster. The original files stay in storage, so this does not free storage space.</p>
        <p className="muted">{photos.length} uploaded {photos.length === 1 ? 'picture' : 'pictures'} to check. Keep this window open.</p>
        {progress && <p role="status">{progress}</p>}
        {problems.slice(0, 5).map((p) => <p className="error" key={p}>{p}</p>)}
        {problems.length > 5 && <p className="error">And {problems.length - 5} more.</p>}
        <div className="actions">
          {busy && <button type="button" onClick={() => (stop.asked = true)}>Stop</button>}
          <button type="button" className="primary" disabled={busy || !photos.length} onClick={() => void start()}>{busy ? 'Working…' : 'Start'}</button>
        </div>
      </div>
    </Dialog>
  );
}
