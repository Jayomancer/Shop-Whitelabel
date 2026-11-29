import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { errorText } from '../core/format';
import { fitZoom, MAX_ZOOM, placePhoto, squareSize } from '../core/photo-frame';
import { Dialog } from './Dialog';

const FRAME = 280;

/** Drag and zoom a photo inside a square; the result replaces the photo. */
export function PhotoAdjust({ source, onDone, onClose }: {
  /** A newly chosen file, or the address of a saved picture. */
  source: File | string;
  onDone: (file: File) => void;
  onClose: () => void;
}) {
  const [photo, setPhoto] = useState<{ image: ImageBitmap; url: string } | null>(null);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const held = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    let gone = false;
    const url = typeof source === 'string' ? source : URL.createObjectURL(source);
    // Loaded as a picture, with sharing allowed, so a photo kept on another address can still be redrawn.
    const picture = new Image();
    picture.crossOrigin = 'anonymous';
    picture.src = url;
    picture
      .decode()
      .then(() => createImageBitmap(picture))
      .then((image) => !gone && setPhoto({ image, url }))
      .catch(() => !gone && setError('This picture could not be opened for repositioning. Add it again from your device.'));
    return () => {
      gone = true;
      if (typeof source !== 'string') URL.revokeObjectURL(url);
    };
  }, [source]);

  const placed = photo && placePhoto(photo.image, FRAME, view.zoom, view.x, view.y);
  const move = (dx: number, dy: number) =>
    photo &&
    setView((v) => {
      const next = placePhoto(photo.image, FRAME, v.zoom, v.x + dx / FRAME, v.y + dy / FRAME);
      return { zoom: next.zoom, x: next.x, y: next.y };
    });

  function drag(e: PointerEvent) {
    if (!held.current) return;
    move(e.clientX - held.current.x, e.clientY - held.current.y);
    held.current = { x: e.clientX, y: e.clientY };
  }

  async function use() {
    if (!photo) return;
    setBusy(true);
    try {
      const size = squareSize(photo.image, view.zoom);
      const at = placePhoto(photo.image, size, view.zoom, view.x, view.y);
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, size, size);
      context.drawImage(photo.image, at.left, at.top, at.width, at.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
      if (!blob) throw new Error('The picture could not be saved.');
      onDone(new File([blob], 'photo.jpg', { type: 'image/jpeg' }));
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <Dialog title="Reposition photo" onClose={onClose}>
      <div className="stack adjust">
        {error && <p className="error" role="alert">{error}</p>}
        {!photo && !error && <p className="muted">Opening the picture…</p>}
        {photo && placed && (
          <>
            <p className="muted">Drag the picture to move it. The square is what shoppers see.</p>
            <div
              className="adjust-frame"
              style={{ width: FRAME, height: FRAME }}
              tabIndex={0}
              role="application"
              aria-label="Photo position. Use the arrow keys to move it."
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                held.current = { x: e.clientX, y: e.clientY };
              }}
              onPointerMove={drag}
              onPointerUp={() => (held.current = null)}
              onPointerCancel={() => (held.current = null)}
              onKeyDown={(e) => {
                const step = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
                if (!step) return;
                e.preventDefault();
                move(step[0]!, step[1]!);
              }}
            >
              <img src={photo.url} crossOrigin="anonymous" alt="" draggable={false} style={{ left: placed.left, top: placed.top, width: placed.width, height: placed.height }} />
            </div>
            <label>
              Zoom
              <input type="range" min={fitZoom(photo.image.width, photo.image.height)} max={MAX_ZOOM} step="any" value={placed.zoom} onChange={(e) => setView({ zoom: Number(e.target.value), x: placed.x, y: placed.y })} />
            </label>
            <div className="actions">
              <button type="button" onClick={() => setView({ zoom: fitZoom(photo.image.width, photo.image.height), x: 0, y: 0 })}>Show whole photo</button>
              <button type="button" onClick={() => setView({ zoom: 1, x: 0, y: 0 })}>Fill the square</button>
              <button type="button" className="primary" disabled={busy} onClick={() => void use()}>Use this photo</button>
            </div>
          </>
        )}
      </div>
    </Dialog>
  );
}
