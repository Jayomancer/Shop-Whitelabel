import { useCallback, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import shop from '@shop';
import { landingReady, link, obj, wantsShop, type Json } from '../core/page';
import { loadPageConfig } from '../data/pages';
import { loadPublicFlags } from '../data/store';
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
  useEffect(() => window.scrollTo(0, 0), [showLanding]);
  // Staff bookmarks such as /sales go to sign-in.
  if (pathname !== '/' && pathname !== '/store') return <Login />;
  if (!data && !error) return <main className="signin"><p>Loading…</p></main>;
  // If the switches cannot be read, try to show the store; it reports its own loading problems.
  if (!data) return <Store wishlist={false} changes={false} staff={false} />;
  const { flags, config } = data;
  if (showLanding) return <LandingPage config={config} staff={false} live={flags.live} />;
  if (flags.storefront) return <Store wishlist={flags.wishlist} changes={flags.ordermods} trade={flags.trade} live={flags.live} referrals={flags.referrals} staff={false} />;
  if (flags.closedlogin) return <Login />;
  const messenger = link(obj(obj(config.landing).contact).messenger);
  return (
    <main className="signin">
      <div className="card narrow">
        <img src={shop.logo} alt="" />
        <h1>Our online store is taking a short break</h1>
        <p>Online ordering is paused right now. Message us and we will gladly help you.</p>
        {messenger && <a href={messenger} target="_blank" rel="noopener noreferrer">Message us</a>}
        {landing && <Link to="/">Back to the home page</Link>}
        <Link to="/login">Staff sign in</Link>
      </div>
    </main>
  );
}
