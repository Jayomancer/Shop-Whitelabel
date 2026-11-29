import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import shop from '@shop';
import { matches } from '../core/format';
import { cartLines, readCart, setQuantity, sortProducts, type CartRow, type Product, type Sort } from '../core/store';
import { listProducts } from '../data/store';
import { amount } from '../ui/money';
import { useLoad } from '../ui/use-load';
import { ProductDialog } from './ProductDialog';
import { StoreCart } from './StoreCart';
import { TrackDialog } from './TrackDialog';

// The same saved cart as the current store, so a visitor keeps it after the switch.
const CART = 'shop_public_store_cart_v1';
const SAVED = 'jt_wish_v1';

function stored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function store(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* private browsing: kept in memory only */
  }
}
function savedList(): string[] {
  try {
    const value: unknown = JSON.parse(stored(SAVED) ?? '[]');
    return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

export function Store({ wishlist, changes, staff }: { wishlist: boolean; changes: boolean; staff: boolean }) {
  const { data, error, reload } = useLoad(listProducts);
  const [fresh, setFresh] = useState<Product[] | null>(null);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState<Sort>('newest');
  const [availableOnly, setAvailableOnly] = useState(true);
  const [savedOnly, setSavedOnly] = useState(false);
  const [limit, setLimit] = useState(48);
  const [cart, setCart] = useState<CartRow[]>(() => readCart(stored(CART)));
  const [saved, setSaved] = useState(savedList);
  const [panel, setPanel] = useState<'cart' | 'track' | null>(null);

  const products = fresh ?? data;
  const open = products?.find((p) => p.sku === params.get('p'));
  const lines = cartLines(cart, products ?? []);
  const count = lines.reduce((n, l) => n + l.quantity, 0);

  useEffect(() => store(CART, cart), [cart]);
  useEffect(() => store(SAVED, saved), [saved]);
  // Remember a referrer's code from the link the visitor used.
  useEffect(() => {
    const code = new URLSearchParams(location.search).get('ref')?.toUpperCase() ?? '';
    if (/^[A-Z0-9]{4,16}$/.test(code)) {
      try {
        localStorage.setItem('shop_referral', code);
      } catch {
        /* not saved */
      }
    }
  }, []);

  const categories = [...new Set((products ?? []).flatMap((p) => p.categories))].sort();
  const shown = sortProducts(
    (products ?? []).filter(
      (p) =>
        (!category || p.categories.includes(category)) &&
        (savedOnly ? saved.includes(p.sku) : !availableOnly || p.stock > 0) &&
        matches(query, p.name, p.sku, p.categories.join(' ')),
    ),
    sort,
  );

  const show = (sku: string | null) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (sku) next.set('p', sku);
      else next.delete('p');
      return next;
    }, { replace: true });
  const add = (p: Product) => setCart((c) => setQuantity(c, p, (c.find((r) => r.sku === p.sku)?.quantity ?? 0) + 1));

  return (
    <div className="shopfront">
      <header>
        <div className="brand">
          <img src={shop.logo} alt="" />
          <strong>{shop.name}</strong>
        </div>
        <button onClick={() => setPanel('track')}>Track order</button>
        <button className="accent" onClick={() => setPanel('cart')}>Cart ({count})</button>
      </header>
      <section className="shop-hero" style={{ backgroundImage: `linear-gradient(90deg, rgba(0,0,0,.65), rgba(0,0,0,.2)), url("${shop.heroImage}")` }}>
        <h1>{shop.name}</h1>
        <p>{shop.tagline}</p>
      </section>
      <main>
        <div className="filters">
          <input type="search" aria-label="Search products" placeholder="Search products" value={query} onChange={(e) => setQuery(e.target.value)} />
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <select aria-label="Show" value={availableOnly ? 'available' : 'all'} onChange={(e) => setAvailableOnly(e.target.value === 'available')}>
            <option value="available">Available</option>
            <option value="all">All items</option>
          </select>
          <select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="newest">Newest first</option>
            <option value="low">Price: low to high</option>
            <option value="high">Price: high to low</option>
            <option value="name">Name</option>
          </select>
          {wishlist && <button aria-pressed={savedOnly} className={savedOnly ? 'primary' : ''} onClick={() => setSavedOnly(!savedOnly)}>♥ Saved ({saved.length})</button>}
        </div>
        {error && <p className="error" role="alert">We could not load the products. <button onClick={() => void reload()}>Try again</button></p>}
        {!products && !error && <p className="muted">Loading products…</p>}
        {products && !shown.length && <p className="muted">No products match.</p>}
        <ul className="products">
          {shown.slice(0, limit).map((p) => (
            <li key={p.sku}>
              <button className="card product" onClick={() => show(p.sku)}>
                {p.photos[0] ? <img src={p.photos[0]} alt="" loading="lazy" /> : <span className="no-photo">No photo</span>}
                <strong>{p.name}</strong>
                <small className="muted">{[p.category, p.condition].filter(Boolean).join(', ')}</small>
                <span className="price">{amount(p.price)}</span>
                <small>{p.stock > 0 ? `${p.stock} in stock` : 'Sold out'}</small>
              </button>
            </li>
          ))}
        </ul>
        {shown.length > limit && <button onClick={() => setLimit(limit + 48)}>Show more</button>}
      </main>
      <footer>
        <Link to={staff ? '/dashboard' : '/login'}>{staff ? 'Back to the dashboard' : 'Staff sign in'}</Link>
      </footer>
      {open && !panel && (
        <ProductDialog
          key={open.sku}
          product={open}
          inCart={cart.find((r) => r.sku === open.sku)?.quantity ?? 0}
          wishlist={wishlist}
          saved={saved.includes(open.sku)}
          onSave={() => setSaved((s) => (s.includes(open.sku) ? s.filter((x) => x !== open.sku) : [...s, open.sku]))}
          onAdd={() => add(open)}
          onClose={() => show(null)}
        />
      )}
      {count > 0 && !panel && <button className="primary floating-cart" onClick={() => { show(null); setPanel('cart'); }}>View cart ({count}), {amount(lines.reduce((s, l) => s + l.total, 0))}</button>}
      {panel === 'cart' && <StoreCart cart={cart} products={products ?? []} onCart={setCart} onProducts={setFresh} onClose={() => setPanel(null)} />}
      {panel === 'track' && <TrackDialog changes={changes} onClose={() => setPanel(null)} />}
    </div>
  );
}
