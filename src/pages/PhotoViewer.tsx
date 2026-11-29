import { useState } from 'react';
import { errorText } from '../core/format';
import type { Item } from '../core/items';
import { downloadFile } from '../ui/download';
import { Dialog } from '../ui/Dialog';

/** Large pictures of one item, with previous, next and download. */
export function PhotoViewer({ item, onClose }: { item: Item; onClose: () => void }) {
  const [at, setAt] = useState(0);
  const [error, setError] = useState('');
  const total = item.photos.length;
  const url = item.photos[at]!;
  const step = (by: number) => setAt((n) => (n + by + total) % total);

  async function download(list: string[]) {
    setError('');
    try {
      for (const photo of list) {
        const response = await fetch(photo);
        if (!response.ok) throw new Error('A picture could not be downloaded');
        const blob = await response.blob();
        const extension = blob.type.split('/')[1]?.replace('jpeg', 'jpg') || 'jpg';
        downloadFile(`${item.sku.replace(/[^A-Za-z0-9_-]/g, '_')}_${item.photos.indexOf(photo) + 1}.${extension}`, blob);
      }
    } catch (e) {
      // Pictures kept on another website cannot be fetched by the app.
      setError(`${errorText(e)}. Use Open full size and save it from there.`);
    }
  }

  return (
    <Dialog title={item.name} onClose={onClose}>
      <div
        className="stack"
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') step(-1);
          if (e.key === 'ArrowRight') step(1);
        }}
      >
        <img className="viewer" src={url} alt={`${item.name}, picture ${at + 1} of ${total}`} />
        {total > 1 && (
          <div className="row">
            <button onClick={() => step(-1)}>Previous</button>
            <span className="muted">{at + 1} of {total}</span>
            <button onClick={() => step(1)}>Next</button>
          </div>
        )}
        <div className="filters">
          <button onClick={() => void download([url])}>Download this picture</button>
          <a className="button" href={url} target="_blank" rel="noopener noreferrer">Open full size</a>
          {total > 1 && <button onClick={() => void download(item.photos)}>Download all {total}</button>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </Dialog>
  );
}
