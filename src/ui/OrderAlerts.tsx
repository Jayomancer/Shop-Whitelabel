import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import shop from '@shop';
import type { Arrival } from '../core/alerts';
import { checkOrders, chime, desktopNotice, loadPrefs, unlockSound, watchOrders } from './alerts';
import { amount } from './money';

const EVERY = 45000;
/** The settings screen sends this to show a sample alert. */
export const TEST_EVENT = 'shop-test-alert';

const describe = (o: Arrival) => `${o.orderNo || 'New order'}, ${o.customerName || 'Customer'}, ${amount(o.total)}`;

/** Watches for new online orders while the app is open. */
export function OrderAlerts() {
  const [arrivals, setArrivals] = useState<Arrival[]>([]);
  const [unread, setUnread] = useState(0);
  const checking = useRef(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  const announce = useCallback((fresh: Arrival[]) => {
    const newest = fresh[0];
    if (!newest) return;
    setArrivals((old) => [...fresh, ...old]);
    setUnread((n) => n + fresh.length);
    const prefs = loadPrefs();
    if (prefs.sound) chime();
    if (prefs.desktop) desktopNotice('New online order', describe(newest));
  }, []);

  const check = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    try {
      announce(await checkOrders());
    } catch {
      /* offline: the next check tries again */
    }
    checking.current = false;
  }, [announce]);

  useEffect(() => {
    const visible = () => void (document.visibilityState === 'visible' && check());
    const test = () => announce([{ id: 'test', orderNo: 'TEST-0001', customerName: 'Test customer', total: 123, status: 'pending' }]);
    const first = window.setTimeout(visible, 2500);
    const timer = window.setInterval(visible, EVERY);
    const stop = watchOrders(() => void check());
    document.addEventListener('visibilitychange', visible);
    document.addEventListener('pointerdown', unlockSound, { once: true });
    window.addEventListener(TEST_EVENT, test);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      stop();
      document.removeEventListener('visibilitychange', visible);
      document.removeEventListener('pointerdown', unlockSound);
      window.removeEventListener(TEST_EVENT, test);
    };
  }, [announce, check]);

  // Opening the sales or orders screen counts as having seen them.
  useEffect(() => {
    if (pathname === '/orders' || pathname === '/sales') {
      setUnread(0);
      setArrivals([]);
    }
  }, [pathname]);

  useEffect(() => {
    document.title = unread ? `(${unread}) ${shop.name}` : shop.name;
    return () => void (document.title = shop.name);
  }, [unread]);

  const newest = arrivals[0];
  if (!newest) return null;
  return (
    <div className="toast" role="status">
      <strong>
        New online order{arrivals.length > 1 ? ` (and ${arrivals.length - 1} more)` : ''}
      </strong>
      <span>{describe(newest)}</span>
      <div className="actions">
        <button
          className="accent"
          onClick={() => {
            setArrivals([]);
            navigate('/orders?status=pending');
          }}
        >
          View
        </button>
        <button onClick={() => setArrivals([])}>Close</button>
      </div>
    </div>
  );
}
