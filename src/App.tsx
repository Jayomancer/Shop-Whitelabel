import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import shop from '@shop';
import { errorText } from './core/format';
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
import { Sales } from './pages/Sales';
import { Settings } from './pages/Settings';
import { PublicSite } from './store/PublicSite';
import { Store } from './store/Store';
import { AppContext } from './ui/app-context';
import { OrderAlerts } from './ui/OrderAlerts';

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

  const signOut = (
    <button
      onClick={() => {
        try {
          sessionStorage.removeItem(CART_KEY);
        } catch {
          /* nothing saved */
        }
        void supabase.auth.signOut();
      }}
    >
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
  if (location.pathname === '/store' || (location.pathname === '/' && location.search.includes('p='))) {
    return <Store wishlist={state.flags.wishlist} changes={state.flags.ordermods} trade={state.flags.trade} live={state.flags.live} referrals={state.flags.referrals} extras={state.flags.storeextras} staff />;
  }

  // A screen shows when its feature is switched on. Cashiers see only their account under Settings.
  const pages = [
    { path: '/dashboard', label: 'Home', show: true, element: <Home /> },
    { path: '/pos', label: 'POS', show: state.flags.pos, element: <Pos /> },
    { path: '/inventory', label: 'Inventory', show: state.flags.inventory, element: <Inventory /> },
    { path: '/sales', label: 'Sales', show: state.flags.sales, element: <Sales /> },
    { path: '/orders', label: 'Orders', show: state.flags.sales, element: <Orders /> },
    { path: '/live', label: 'Live selling', show: state.flags.live, element: <Live /> },
    { path: '/trade-offers', label: 'Trade offers', show: state.flags.trade, element: <Trades /> },
    { path: '/referrals', label: 'Referrals', show: state.role !== 'cashier' && state.flags.referrals, element: <Referrals /> },
    { path: '/consignment', label: 'Consignment', show: state.role !== 'cashier' && state.flags.consignment, element: <Consignment /> },
    { path: '/customers', label: 'Customers', show: state.flags.customers, element: <Customers /> },
    { path: '/expenses', label: 'Expenses', show: state.flags.expenses, element: <Expenses /> },
    { path: '/reports', label: 'Reports', show: state.role !== 'cashier' && state.flags.reports, element: <Reports /> },
    { path: '/money', label: 'Money', show: state.role !== 'cashier' && state.flags.money, element: <Money /> },
    { path: '/design', label: 'Page design', show: state.role !== 'cashier' && (state.flags.storefront || state.flags.landing), element: <Design /> },
    { path: '/settings', label: 'Settings', show: true, element: <Settings /> },
  ].filter((p) => p.show);

  return (
    <AppContext.Provider value={{ ...state, reload }}>
      <div className="shell">
        <aside>
          <div className="brand">
            <img src={shop.logo} alt="" />
            <strong>{shop.name}</strong>
          </div>
          <nav>
            {pages.map((p) => (
              <NavLink key={p.path} to={p.path}>{p.label}</NavLink>
            ))}
            {state.flags.storefront && <Link to="/store">View store</Link>}
          </nav>
          {signOut}
        </aside>
        <main className="page">
          {error && <p className="error" role="alert">{error}</p>}
          <Routes>
            {pages.map((p) => (
              <Route key={p.path} path={p.path} element={p.element} />
            ))}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </main>
      </div>
      {state.flags.sales && state.flags.orderalerts && <OrderAlerts />}
    </AppContext.Provider>
  );
}
