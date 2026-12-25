import { useState } from 'react';
import { isDropped, postPicks } from '../../core/automations';
import type { Item } from '../../core/items';
import { today } from '../../core/sales';
import { loadAutomations } from '../../data/automations';
import { Dialog } from '../../ui/Dialog';
import { Price } from '../../ui/Price';
import { Status } from '../../ui/Status';
import { useLoad } from '../../ui/use-load';
import { CaptionDialog } from './CaptionDialog';

/** A few items worth posting on Facebook today, each with a caption. */
export function PostToday({ items, onClose }: { items: Item[]; onClose: () => void }) {
  const { data, error, reload } = useLoad(loadAutomations);
  const [captioning, setCaptioning] = useState<Item | null>(null);
  const picks = data ? postPicks(items, data.posted, today()) : [];
  return (
    <Dialog title="What to post today" onClose={onClose}>
      <div className="stack">
        <p className="muted">Up to 3 items a day: price drops first, then ones you have not posted. Copying a caption counts as posted.</p>
        <Status error={error} loading={!data} onRetry={reload} />
        {data && !picks.length && <p className="success">Nothing left to post today.</p>}
        <ul className="post-list">
          {picks.map((i) => (
            <li key={i.sku}>
              <img src={i.photos[0]} alt="" />
              <span><strong>{i.name}</strong><Price of={i} />{isDropped(i) && <small className="muted"> Price drop</small>}</span>
              <button type="button" className="primary" onClick={() => setCaptioning(i)}>Caption</button>
            </li>
          ))}
        </ul>
      </div>
      {captioning && <CaptionDialog item={captioning} onClose={() => { setCaptioning(null); void reload(); }} />}
    </Dialog>
  );
}
