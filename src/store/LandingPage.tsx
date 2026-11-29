import { useEffect } from 'react';
import { liveSettings } from '../core/live';
import { link, obj, text, type Json } from '../core/page';
import { trackVisit } from '../data/pages';
import { listProducts } from '../data/store';
import { useLoad } from '../ui/use-load';
import { Landing } from './Landing';
import { LiveButton } from './LiveButton';

let viewed = false;

export function LandingPage({ config, staff, live = false }: { config: Json; staff: boolean; live?: boolean }) {
  const { data } = useLoad(listProducts);
  const title = text(obj(obj(config.landing).seo).title);

  useEffect(() => {
    if (!title) return;
    const before = document.title;
    document.title = title;
    return () => void (document.title = before);
  }, [title]);
  // Staff visits are not counted.
  useEffect(() => {
    if (staff || viewed) return;
    viewed = true;
    trackVisit('view');
  }, [staff]);

  const facebook = link(obj(obj(config.landing).contact).facebook);
  return (
    <>
      <Landing config={config} products={data ?? []} feed={live && liveSettings(config).feed ? facebook : ''} onEvent={staff ? undefined : trackVisit} />
      {live && <LiveButton config={config} />}
    </>
  );
}
