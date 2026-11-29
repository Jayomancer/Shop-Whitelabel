import { useEffect } from 'react';
import { obj, text, type Json } from '../core/page';
import { trackVisit } from '../data/pages';
import { listProducts } from '../data/store';
import { useLoad } from '../ui/use-load';
import { Landing } from './Landing';

let viewed = false;

export function LandingPage({ config, staff }: { config: Json; staff: boolean }) {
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

  return <Landing config={config} products={data ?? []} onEvent={staff ? undefined : trackVisit} />;
}
