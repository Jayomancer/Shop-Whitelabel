import { Link, useLocation } from 'react-router-dom';
import shop from '@shop';
import { loadPublicFlags } from '../data/store';
import { Login } from '../pages/Login';
import { useLoad } from '../ui/use-load';
import { Store } from './Store';

/** What a visitor who is not signed in sees at the shop's main address. */
export function PublicSite() {
  const { pathname } = useLocation();
  const { data: flags, error } = useLoad(loadPublicFlags);
  // Staff bookmarks such as /sales go to sign-in.
  if (pathname !== '/' && pathname !== '/store') return <Login />;
  if (!flags && !error) return <main className="signin"><p>Loading…</p></main>;
  // If the switches cannot be read, try to show the store; it reports its own loading problems.
  if (!flags || flags.storefront) return <Store wishlist={flags?.wishlist ?? false} changes={flags?.ordermods ?? false} staff={false} />;
  if (flags.closedlogin) return <Login />;
  return (
    <main className="signin">
      <div className="card narrow">
        <img src={shop.logo} alt="" />
        <h1>Our online store is taking a short break</h1>
        <p>Online ordering is paused right now. Message us and we will gladly help you.</p>
        <Link to="/login">Staff sign in</Link>
      </div>
    </main>
  );
}
