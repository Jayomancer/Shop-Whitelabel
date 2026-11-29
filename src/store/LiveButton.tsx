import { useState } from 'react';
import { liveSettings, liveVideoSrc } from '../core/live';
import type { Json } from '../core/page';
import { Dialog } from '../ui/Dialog';

/** "Live now" button for visitors. Facebook is only loaded after it is tapped. */
export function LiveButton({ config }: { config: Json }) {
  const live = liveSettings(config);
  const [open, setOpen] = useState(false);
  if (!live.on || !live.url) return null;
  const title = live.title || 'LIVE NOW — tap to watch';
  return (
    <>
      <button type="button" className="live-button" onClick={() => setOpen(true)}>{title}</button>
      {open && (
        <Dialog title={title} onClose={() => setOpen(false)}>
          <div className="stack">
            <iframe className="live-video" title="Live video" src={liveVideoSrc(live.url)} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen />
            <a href={live.url} target="_blank" rel="noopener noreferrer">Watch on Facebook</a>
          </div>
        </Dialog>
      )}
    </>
  );
}
