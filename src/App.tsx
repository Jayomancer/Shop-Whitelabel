import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import shop from '@shop';
import { errorText } from './core/format';
import { EMPTY_MENU, isHeading, shownMenu, type MenuLayout } from './core/menu';
import { loadMenu } from './data/menu';
import { Books } from './pages/Books';
import { ArrangeMenu } from './ui/ArrangeMenu';
import { Dialog } from './ui/Dialog';
import { useDarkMode } from './ui/dark-mode';
import { Offline } from './ui/Offline';
import { MenuIcon } from './ui/MenuIcon';
import { useNewCount } from './ui/use-new-count';
import { countNewSellRequests } from './data/sell';
import { countNewTrades } from './data/trade';
import { SellRequests } from './pages/SellRequests';
import { loadWorkspace, type Workspace } from './data/api';
import { supabase } from './data/supabase';
import { Consignment } from './pages/Consignment';
import { Customers } from './pages/Customers';
import { Live } from './pages/Live';
import { Referrals } from './pages/Referrals';
import { Trades } from './pages/Trades';
import { Design } from './pages/Design';
import { Expenses } from './pages/Expenses';
import { Money } from './pages/Money';
import { Reports } from './pages/Reports';
import { Home } from './pages/Home';
import { Inventory } from './pages/Inventory';
import { Orders } from './pages/Orders';
import { CART_KEY, Pos } from './pages/Pos';
import { LIVE_KEYS } from './pages/live/Entry';
import { Sales } from './pages/Sales';
import { Settings } from './pages/Settings';
import { PublicSite } from './store/PublicSite';
import { Store } from './store/Store';
import { AppContext } from './ui/app-context';
import { OrderAlerts } from './ui/OrderAlerts';
import { ClassicSwitch } from './ui/ClassicSwitch';

function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="signin">
      <div className="card narrow">
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return <Notice title="Loading…" />;
  if (!session) return <PublicSite />;
  return <SignedIn key={session.user.id} userId={session.user.id} email={session.user.email ?? ''} />;
}

function SignedIn({ userId, email }: { userId: string; email: string }) {
  const location = useLocation();
  const [state, setState] = useState<Workspace | null | 'denied'>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      setState((await loadWorkspace(userId, email)) ?? 'denied');
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [userId, email]);
  useEffect(() => void reload(), [reload]);
  const [menu, setMenu] = useState<MenuLayout>(EMPTY_MENU);
  const [panel, setPanel] = useState<'arrange' | 'more' | null>(null);
  const arranging = typeof state === 'object' && !!state?.flags.menuorder;
  // The usual order is fine if the saved one cannot be read.
  useEffect(() => {
    if (arranging) loadMenu().then(setMenu, () => {});
  }, [arranging]);
  const onStore = location.pathname === '/store' || (location.pathname === '/' && location.search.includes('p='));
  const canDarken = typeof state === 'object' && !!state?.flags.darkmode && !onStore;
  const [dark, toggleDark] = useDarkMode(canDarken);
  useEffect(() => setPanel(null), [location.pathname]);
  const newTrades = useNewCount(typeof state === 'object' && !!state?.flags.trade && !onStore, location.pathname, countNewTrades);
  const newSells = useNewCount(typeof state === 'object' && !!state?.flags.sellrequests && state.role !== 'cashier' && !onStore, location.pathname, countNewSellRequests);

  const signOut = (
    <button
      onClick={() => {
        try {
          sessionStorage.removeItem(CART_KEY);
          Object.values(LIVE_KEYS).forEach((key) => sessionStorage.removeItem(key));
        } catch {
          /* nothing saved */
        }
        void supabase.auth.signOut();
      }}
    >
      {typeof state === 'object' && state?.flags.menuicons && <MenuIcon name="signout" />}
      Sign out
    </button>
  );

  if (state === 'denied') {
    return (
      <Notice title="No access">
        <p>This account is not on the staff list. Ask the shop owner to add it.</p>
        {signOut}
      </Notice>
    );
  }
  if (!state) {
    return error ? (
      <Notice title="Could not load the shop">
        <p className="error">{error}</p>
        <button onClick={() => void reload()}>Try again</button>
        {signOut}
      </Notice>
    ) : (
      <Notice title="Loading…" />
    );
  }

  // Staff can look at the store, and shared product links (/?p=...) open it.
  if (onStore) {
    return <Store wishlist={state.flags.wishlist} changes={state.flags.ordermods} sell={state.flags.sellrequests} trade={state.flags.trade} live={state.flags.live} referrals={state.flags.referrals} extras={state.flags.storeextras} staff />;
  }

  // A screen shows when its feature is switched on. Cashiers see only their account under Settings.
  const pages = [
    { path: '/dashboard', label: 'Home', show: true, element: <Home /> },
    { path: '/pos', label: 'POS', show: state.flags.pos, element: <Pos /> },
    { path: '/inventory', label: 'Inventory', show: state.flags.inventory, element: <Inventory /> },
    { path: '/sales', label: 'Sales', show: state.flags.sales, element: <Sales /> },
    { path: '/books', label: 'Books & Sales', show: state.flags.books && state.role !== 'cashier', element: <Books /> },
    { path: '/orders', label: 'Orders', show: state.flags.sales, element: <Orders /> },
    { path: '/live', label: 'Live selling', show: state.flags.live, element: <Live /> },
    { path: '/trade-offers', label: 'Trade offers', show: state.flags.trade, element: <Trades /> },
    { path: '/sell-requests', label: 'Sell requests', show: state.role !== 'cashier' && state.flags.sellrequests, element: <SellRequests /> },
    { path: '/referrals', label: 'Referrals', show: state.role !== 'cashier' && state.flags.referrals, element: <Referrals /> },
    { path: '/consignment', label: 'Consignment', show: state.role !== 'cashier' && state.flags.consignment, element: <Consignment /> },
    { path: '/customers', label: 'Customers', show: state.flags.customers, element: <Customers /> },
    { path: '/expenses', label: 'Expenses', show: state.flags.expenses, element: <Expenses /> },
    { path: '/reports', label: 'Reports', show: state.role !== 'cashier' && state.flags.reports, element: <Reports /> },
    { path: '/money', label: 'Money', show: state.role !== 'cashier' && state.flags.money, element: <Money /> },
    { path: '/design', label: 'Page design', show: state.role !== 'cashier' && (state.flags.storefront || state.flags.landing), element: <Design /> },
    { path: '/settings', label: 'Settings', show: true, element: <Settings /> },
  ].filter((p) => p.show);

  const paths = pages.map((p) => p.path);
  const entries = shownMenu(paths, state.flags.menuorder ? menu : EMPTY_MENU);
  const icon = (name: string) => state.flags.menuicons && <MenuIcon name={name} />;
  const links = entries.map((entry) =>
    isHeading(entry) ? (
      <span className="nav-heading" key={entry}>{entry.slice(1)}</span>
    ) : (
      <NavLink key={entry} to={entry}>
        {icon(entry)}
        {pages.find((p) => p.path === entry)!.label}
        {entry === '/trade-offers' && newTrades > 0 && <span className="count" aria-label={`${newTrades} new`}>{newTrades}</span>}
        {entry === '/sell-requests' && newSells > 0 && <span className="count" aria-label={`${newSells} new`}>{newSells}</span>}
      </NavLink>
    ),
  );
  const canArrange = state.flags.menuorder && state.role !== 'cashier';
  const tools = (
    <>
      {canDarken && <button aria-pressed={dark} onClick={toggleDark}>{icon(dark ? 'light' : 'dark')}{dark ? 'Light mode' : 'Dark mode'}</button>}
      {canArrange && <button onClick={() => setPanel('arrange')}>{icon('arrange')}Arrange menu</button>}
      {signOut}
    </>
  );
  // The phone bar holds the four most used screens that are available.
  const bar = ['/dashboard', '/pos', '/inventory', '/sales'].flatMap((path) => pages.filter((p) => p.path === path && entries.includes(path)));
  const bottomBar = state.flags.bottombar;

  return (
    <AppContext.Provider value={{ ...state, reload }}>
      <div className={['shell', bottomBar && 'with-bar', !state.flags.menuicons && 'no-icons'].filter(Boolean).join(' ')}>
        <aside>
          <div className="brand">
            <img src={shop.logo} alt="" />
            <strong>{shop.name}</strong>
          </div>
          <nav>
            {links}
            {state.flags.storefront && <Link to="/store">{icon('store')}View store</Link>}
          </nav>
          <div className="tools">{tools}</div>
        </aside>
        <main className="page">
          <Offline />
          {state.flags.classicview && <ClassicSwitch classicUrl={shop.classicUrl} path={location.pathname} />}
          {error && <p className="error" role="alert">{error}</p>}
          <Routes>
            {pages.map((p) => (
              <Route key={p.path} path={p.path} element={p.element} />
            ))}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
      {bottomBar && (
        <div className="bottom-bar">
          {bar.map((p) => <NavLink key={p.path} to={p.path}>{icon(p.path)}{p.label}</NavLink>)}
          <button aria-expanded={panel === 'more'} onClick={() => setPanel('more')}>{icon('more')}More</button>
        </div>
      )}
      {panel === 'more' && (
        <Dialog title="Menu" onClose={() => setPanel(null)}>
          <div className="stack">
            <nav className="sheet" onClick={(e) => (e.target as HTMLElement).closest('a') && setPanel(null)}>
              {links}
              {state.flags.storefront && <Link to="/store">{icon('store')}View store</Link>}
            </nav>
            <div className="actions">{tools}</div>
          </div>
        </Dialog>
      )}
      {panel === 'arrange' && <ArrangeMenu pages={pages} layout={menu} onSaved={setMenu} onClose={() => setPanel(null)} />}
      {state.flags.sales && state.flags.orderalerts && <OrderAlerts />}
    </AppContext.Provider>
  );
}
