import { useState } from 'react';
import { moveTo } from '../../core/page';

/** One picture of an item: a saved address, or a file waiting to be uploaded. */
export interface Pic {
  url: string;
  file?: File;
}

export const newPic = (file: File): Pic => ({ url: URL.createObjectURL(file), file });

/** The item's pictures in order. The first is the main one. */
export function PhotoList({ pics, canAdjust, onChange, onAdjust }: {
  pics: Pic[];
  canAdjust: boolean;
  onChange: (pics: Pic[]) => void;
  onAdjust: (pic: Pic) => void;
}) {
  const [dragged, setDragged] = useState<number | null>(null);
  return (
    <ul className="photos">
      {pics.map((pic, i) => (
        <li
          key={pic.url}
          draggable
          onDragStart={() => setDragged(i)}
          onDragEnd={() => setDragged(null)}
          onDragOver={(e) => dragged !== null && e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (dragged !== null) onChange(moveTo(pics, dragged, i));
            setDragged(null);
          }}
        >
          <img src={pic.url} alt={`Picture ${i + 1}`} draggable={false} />
          {i === 0 ? <small className="main-tag">Main picture</small> : <button type="button" onClick={() => onChange(moveTo(pics, i, 0))}>Make main</button>}
          <span className="photo-moves">
            <button type="button" disabled={i === 0} aria-label={`Move picture ${i + 1} earlier`} title="Move earlier" onClick={() => onChange(moveTo(pics, i, i - 1))}>←</button>
            <button type="button" disabled={i === pics.length - 1} aria-label={`Move picture ${i + 1} later`} title="Move later" onClick={() => onChange(moveTo(pics, i, i + 1))}>→</button>
            <button type="button" aria-label={`Remove picture ${i + 1}`} title="Remove" onClick={() => onChange(pics.filter((p) => p !== pic))}>×</button>
          </span>
          {canAdjust && <button type="button" onClick={() => onAdjust(pic)}>Reposition</button>}
        </li>
      ))}
    </ul>
  );
}
