import { Fragment, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import shop from '@shop';
import { matches } from '../core/format';
import { announcements, DEFAULT_STORE_SECTIONS, list, num, obj, text, type Json, messengerLink } from '../core/page';
import { addViewed, cartLines, inPriceRange, readCart, savedStrings, setQuantity, sortProducts, type CartRow, type Product, type Sort } from '../core/store';
import { loadPageConfig } from '../data/pages';
import { listProducts } from '../data/store';
import { Announcements, LegalFooter, StoreBlock } from './PageParts';
import { amount } from '../ui/money';
import { useLoad } from '../ui/use-load';
import { LiveButton } from './LiveButton';
import { ProductDialog } from './ProductDialog';
import { Picks, ProductList } from './ProductList';
import { useReferral } from './use-referral';
import { SellForm } from './SellForm';
import { StoreCart } from './StoreCart';
import { Dialog } from '../ui/Dialog';
import { storePayment } from '../core/payment';
import { presetStyle } from '../core/presets';
import { words } from '../core/wording';
import { TrackDialog } from './TrackDialog';
import { SearchBox } from '../ui/SearchBox';

// The same saved cart as the current store, so a visitor keeps it after the switch.
const CART = 'shop_public_store_cart_v1';
const SAVED = 'jt_wish_v1';
const VIEWED = 'jt_store_recent_v1';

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

// The store still works if the page settings cannot be read.
const loadSettings = () => loadPageConfig().catch((): Json => ({}));

interface Props {
  wishlist: boolean;
  changes: boolean;
  trade?: boolean;
  /** Visitors may ask the shop to sell an item for them. */
  sell?: boolean;
  live?: boolean;
  /** Shows the Messenger button and "Ask about this item". */
  messenger?: boolean;
  referrals?: boolean;
  staff: boolean;
  /** Price filter, photo zoom, suggestions, recently viewed and remembered details. */
  extras?: boolean;
  /** Given by the designer to preview unpublished settings. */
  preview?: Json;
}

export function Store({ wishlist, changes, sell = false, trade = false, live = false, messenger = false, referrals = false, staff, extras = true, preview }: Props) {
  const { data: published } = useLoad(loadSettings);
  const config = preview ?? published ?? {};
  const w = words(config, shop.name);
  const chat = messengerLink(config, shop.messenger);
  const catalog = obj(config.catalog);
  const landingOn = obj(config.landing).enabled === true;
  const banner = obj(config.banner);
  const { data, error, reload } = useLoad(listProducts);
  const [fresh, setFresh] = useState<Product[] | null>(null);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState(() => params.get('cat') ?? '');
  const [chosenSort, setSort] = useState<Sort | null>(null);
  const [chosenAvailable, setAvailableOnly] = useState<boolean | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  // On phones the extra filters stay folded until asked for.
  const [folded, setFolded] = useState(true);
  const [more, setMore] = useState(0);
  const [cart, setCart] = useState<CartRow[]>(() => readCart(stored(CART)));
  const [saved, setSaved] = useState(() => savedStrings(stored(SAVED)));
  const [viewed, setViewed] = useState(() => savedStrings(stored(VIEWED)));
  const [min, setMin] = useState('');
  const [max, setMax] = useState('');
  const [panel, setPanel] = useState<'cart' | 'track' | null>(null);

  const products = fresh ?? data;
  const open = products?.find((p) => p.sku === params.get('p'));
  const lines = cartLines(cart, products ?? []);
  const count = lines.reduce((n, l) => n + l.quantity, 0);

  useEffect(() => {
    store(CART, cart);
  }, [cart]);
  useEffect(() => {
    store(SAVED, saved);
  }, [saved]);
  useEffect(() => {
    store(VIEWED, viewed);
  }, [viewed]);
  const openSku = open?.sku;
  // Looking at the designer's preview does not count as viewing.
  useEffect(() => {
    if (openSku && !preview) setViewed((v) => addViewed(v, openSku));
  }, [openSku, !preview]); // eslint-disable-line react-hooks/exhaustive-deps
  const priceFilter = extras && catalog.showPriceFilter !== false;
  const recent = extras && catalog.showRecentlyViewed !== false ? viewed.flatMap((sku) => (products ?? []).filter((p) => p.sku === sku && p.sku !== openSku)).slice(0, 6) : [];
  const referrer = useReferral(referrals && !preview);

  // Until the visitor chooses, follow the shop's settings.
  const savedSort: Record<string, Sort> = { newest: 'newest', price_asc: 'low', price_desc: 'high', price_low: 'low', price_high: 'high', name: 'name' };
  const sort = chosenSort ?? savedSort[text(catalog.defaultSort)] ?? 'newest';
  const availableOnly = chosenAvailable ?? catalog.hideSoldOut !== false;
  const pageSize = num(catalog.pageSize, 24, 8, 96);
  const limit = pageSize + more;
  const filtering = !!(query.trim() || category || savedOnly || (priceFilter && (min || max)));
  const active = [chosenSort !== null, chosenAvailable !== null, savedOnly, priceFilter && !!(min || max)].filter(Boolean).length;
  const custom = list(config.sections);
  const sections = (custom.length ? custom : DEFAULT_STORE_SECTIONS).filter((s) => s.enabled !== false);
  // Every product must stay reachable, even if the "All products" section was removed.
  const layout = filtering ? [{ id: 'all', type: 'all', title: '' }] : sections.some((s) => s.type === 'all') ? sections : [...sections, { id: 'all', type: 'all', title: 'All products' }];

  const categories = [...new Set((products ?? []).flatMap((p) => p.categories))].sort();
  const shown = sortProducts(
    (products ?? []).filter(
      (p) =>
        (!category || p.categories.includes(category)) &&
        (savedOnly ? saved.includes(p.sku) : !availableOnly || p.stock > 0) &&
        (!priceFilter || inPriceRange(p.price, min, max)) &&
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
  // The form has its own address (?sell=1), so the shop can share a link to it.
  const selling = (on: boolean) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (on) next.set('sell', '1');
      else next.delete('sell');
      return next;
    }, { replace: true });
  const add = (p: Product) => setCart((c) => setQuantity(c, p, (c.find((r) => r.sku === p.sku)?.quantity ?? 0) + 1));

  return (
    <div className="shopfront" style={presetStyle(config)}>
      <Announcements items={announcements(config)} />
      <header>
        <div className="brand">
          <img src={shop.logo} alt="" />
          <strong>{shop.name}</strong>
        </div>
        {sell && <button onClick={() => selling(true)}>Sell with us</button>}
        <button onClick={() => setPanel('track')}>Track order</button>
        <button className="accent" onClick={() => setPanel('cart')}>Cart ({count})</button>
      </header>
      <section className="shop-hero" style={{ backgroundImage: `linear-gradient(90deg, rgba(0,0,0,.65), rgba(0,0,0,.2)), url("${shop.heroImage}")` }}>
        <h1>{text(banner.title, shop.name)}</h1>
        <p>{text(banner.subtitle, shop.tagline)}</p>
      </section>
      <main>
        <div className="filters shop-filters">
          <SearchBox label="Search products" placeholder="Search products" value={query} onChange={(text) => setQuery(text)} />
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">All categories</option>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </select>
          <button type="button" className="fold" aria-expanded={!folded} onClick={() => setFolded(!folded)}>{folded ? 'Filters' : 'Hide filters'}{folded && active > 0 ? ` (${active})` : ''}</button>
          <div className={folded ? 'more-filters folded' : 'more-filters'}>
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
          {priceFilter && (
            <div className="price-range">
              <input type="number" min="0" inputMode="decimal" aria-label="Lowest price" placeholder="Min price" value={min} onChange={(e) => setMin(e.target.value)} />
              <input type="number" min="0" inputMode="decimal" aria-label="Highest price" placeholder="Max price" value={max} onChange={(e) => setMax(e.target.value)} />
            </div>
          )}
          {wishlist && <button aria-pressed={savedOnly} className={savedOnly ? 'primary' : ''} onClick={() => setSavedOnly(!savedOnly)}>♥ {w('wishlist', 'list')} ({saved.length})</button>}
          </div>
        </div>
        {error && <p className="error" role="alert">We could not load the products. <button onClick={() => void reload()}>Try again</button></p>}
        {!products && !error && <p className="muted">Loading products…</p>}
        {products && !shown.length && <p className="muted">{savedOnly && !saved.length ? w('wishlist', 'empty') : 'No products match.'}</p>}
        {!filtering && referrer && referrer.skus.length > 0 && <Picks name={referrer.name} products={(products ?? []).filter((p) => p.stock > 0 && referrer.skus.includes(p.sku))} onOpen={show} />}
        {layout.map((section, index) => {
          const key = text(section.id, String(index));
          const recentBlock = (title: string) => recent.length > 0 && (
            <section className="stack">
              <div className="row"><h2>{title}</h2><button onClick={() => setViewed([])}>Clear</button></div>
              <ProductList products={recent} onOpen={show} />
            </section>
          );
          if (section.type === 'viewed') return <Fragment key={key}>{recentBlock(text(section.title) || 'Recently viewed')}</Fragment>;
          const addRecent = section.type === 'all' && !filtering && !layout.some((s) => s.type === 'viewed');
          if (section.type === 'hero' || section.type === 'text') return <StoreBlock key={key} section={section} />;
          let picks: Product[];
          if (section.type === 'all') picks = shown.slice(0, limit);
          else {
            const available = sortProducts((products ?? []).filter((p) => p.stock > 0), 'newest');
            const codes = text(section.category).split(',').map((c) => c.trim());
            picks =
              section.type === 'category' ? available.filter((p) => p.categories.includes(text(section.category)))
              : section.type === 'featured' ? codes.flatMap((c) => available.filter((p) => p.sku === c))
              : available;
            picks = picks.slice(0, num(section.limit, 6, 1, 24));
          }
          if (!picks.length) return null;
          return (
            <Fragment key={key}>
              {addRecent && recentBlock('Recently viewed')}
              <section className="stack">
                {text(section.title) && <h2>{text(section.title)}</h2>}
                <ProductList products={picks} onOpen={show} />
                {section.type === 'all' && shown.length > limit && <button onClick={() => setMore(more + pageSize)}>{text(catalog.loadMoreLabel, 'Show more')}</button>}
              </section>
            </Fragment>
          );
        })}
      </main>
      <footer>
        <LegalFooter config={config} />
        {landingOn && !staff && <p><Link to="/">Home page</Link></p>}
        <Link to={staff ? '/dashboard' : '/login'}>{staff ? 'Back to the dashboard' : 'Staff sign in'}</Link>
      </footer>
      {open && !panel && (
        <ProductDialog
          key={open.sku}
          product={open}
          inCart={cart.find((r) => r.sku === open.sku)?.quantity ?? 0}
          wishlist={wishlist}
          words={w}
          trade={trade}
          messenger={chat}
          ask={messenger}
          saved={saved.includes(open.sku)}
          onSave={() => setSaved((s) => (s.includes(open.sku) ? s.filter((x) => x !== open.sku) : [...s, open.sku]))}
          onAdd={() => add(open)}
          onClose={() => show(null)}
          extras={extras}
          products={products ?? []}
          onOpen={show}
        />
      )}
      {count > 0 && !panel && <button className="primary floating-cart" onClick={() => { show(null); setPanel('cart'); }}>View cart ({count}), {amount(lines.reduce((s, l) => s + l.total, 0))}</button>}
      {messenger && chat && !open && !panel && !preview && <a className={count > 0 ? 'chat-button above-cart' : 'chat-button'} href={chat} target="_blank" rel="noopener noreferrer">Message us</a>}
      {live && !panel && !preview && <LiveButton config={config} />}
      {sell && !preview && params.get('sell') && (
        <Dialog title="Sell your item with us" onClose={() => selling(false)}>
          <SellForm categories={categories} onDone={() => selling(false)} />
        </Dialog>
      )}
      {panel === 'cart' && <StoreCart cart={cart} products={products ?? []} onCart={setCart} onProducts={setFresh} words={w} payment={storePayment(config)} remember={extras} onTrack={() => setPanel('track')} onClose={() => setPanel(null)} />}
      {panel === 'track' && <TrackDialog words={w} changes={changes} onClose={() => setPanel(null)} />}
    </div>
  );
}
