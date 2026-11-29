import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { loadBrand, loadFlags, loadRole } from './lib/api';
import { AppContext, type AppState } from './lib/app-context';
import { applyBrand } from './lib/brand';
import { supabase } from './lib/supabase';
import { errorText } from './lib/use-load';
import { Inventory } from './pages/Inventory';
import { Login } from './pages/Login';
import { Pos } from './pages/Pos';
import { Sales } from './pages/Sales';
import { Settings } from './pages/Settings';

function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <main className="center">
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
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!supabase) {
    return (
      <Notice title="Connect a database">
        <p>
          Copy <code>.env.example</code> to <code>.env.local</code>, fill in your Supabase URL and anon key, then restart.
        </p>
      </Notice>
    );
  }
  if (session === undefined) return <Notice title="Loading…" />;
  if (!session) return <Login />;
  return <Workspace key={session.user.id} userId={session.user.id} />;
}

function Workspace({ userId }: { userId: string }) {
  const [state, setState] = useState<Omit<AppState, 'reload'> | null | 'denied'>(null);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    try {
      const role = await loadRole(userId);
      if (!role) return setState('denied');
      const [brand, flags] = await Promise.all([loadBrand(), loadFlags()]);
      applyBrand(brand);
      setState({ role, brand, flags });
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }, [userId]);

  useEffect(() => void reload(), [reload]);

  const signOut = <button onClick={() => void supabase?.auth.signOut()}>Sign out</button>;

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
        <button onClick={() => void reload()}>Try again</button> {signOut}
      </Notice>
    ) : (
      <Notice title="Loading…" />
    );
  }

  const { brand, flags, role } = state;
  const pages = [
    { path: '/pos', label: 'Sell', show: flags.pos, element: <Pos /> },
    { path: '/inventory', label: 'Inventory', show: flags.inventory, element: <Inventory /> },
    { path: '/sales', label: 'Sales', show: flags.sales, element: <Sales /> },
    { path: '/settings', label: 'Settings', show: role !== 'staff', element: <Settings /> },
  ].filter((p) => p.show);
  const home = pages[0]?.path;

  return (
    <AppContext.Provider value={{ ...state, reload }}>
      <header className="topbar">
        <div className="brand">
          {brand.logoUrl && <img src={brand.logoUrl} alt="" />}
          <strong>{brand.shopName}</strong>
        </div>
        <nav>
          {pages.map((p) => (
            <NavLink key={p.path} to={p.path}>
              {p.label}
            </NavLink>
          ))}
        </nav>
        {signOut}
      </header>
      <main className="page">
        {error && <p className="error">{error}</p>}
        <Routes>
          {pages.map((p) => (
            <Route key={p.path} path={p.path} element={p.element} />
          ))}
          <Route path="*" element={home ? <Navigate to={home} replace /> : <p>All features are switched off.</p>} />
        </Routes>
      </main>
    </AppContext.Provider>
  );
}
