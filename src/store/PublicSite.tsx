import { useCallback, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import shop from '@shop';
import { landingReady, messengerLink, wantsShop, type Json } from '../core/page';
import { loadPageConfig } from '../data/pages';
import { loadPublicFlags } from '../data/store';
import { words } from '../core/wording';
import { Login } from '../pages/Login';
import { useLoad } from '../ui/use-load';
import { LandingPage } from './LandingPage';
import { Store } from './Store';

/** What a visitor who is not signed in sees at the shop's main address. */
export function PublicSite() {
  const { pathname, search, hash } = useLocation();
  const load = useCallback(async () => {
    const [flags, config] = await Promise.all([loadPublicFlags(), loadPageConfig().catch((): Json => ({}))]);
    return { flags, config };
  }, []);
  const { data, error } = useLoad(load);
  const landing = !!data && data.flags.landing && landingReady(data.config);
  const showLanding = landing && pathname === '/' && !wantsShop(search) && hash !== '#shop';
  // Moving between the home page and the shop starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [showLanding]);
  // Staff bookmarks such as /sales go to sign-in.
  if (pathname !== '/' && pathname !== '/store') return <Login />;
  if (!data && !error) return <main className="signin"><p>Loading…</p></main>;
  // If the switches cannot be read, try to show the store; it reports its own loading problems.
  if (!data) return <Store wishlist={false} changes={false} staff={false} />;
  const { flags, config } = data;
  if (showLanding) return <LandingPage config={config} staff={false} live={flags.live} />;
  if (flags.storefront) return <Store wishlist={flags.wishlist} changes={flags.ordermods} sell={flags.sellrequests} trade={flags.trade} live={flags.live} messenger={flags.messenger} referrals={flags.referrals} extras={flags.storeextras} staff={false} />;
  if (flags.closedlogin) return <Login />;
  const messenger = messengerLink(config, shop.messenger);
  const w = words(config, shop.name);
  return (
    <main className="signin">
      <div className="card narrow">
        <img src={shop.logo} alt="" />
        <h1><span aria-hidden="true">{w('closed', 'emoji')} </span>{w('closed', 'title')}</h1>
        <p>{w('closed', 'body')}</p>
        {messenger && <a href={messenger} target="_blank" rel="noopener noreferrer">{w('closed', 'button')}</a>}
        {landing && <Link to="/">{w('closed', 'home')}</Link>}
        <Link to="/login">Staff sign in</Link>
      </div>
    </main>
  );
}
