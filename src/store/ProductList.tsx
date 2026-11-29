import type { Product } from '../core/store';
import { amount } from '../ui/money';

export function ProductList({ products, onOpen }: { products: Product[]; onOpen: (sku: string) => void }) {
  return (
    <ul className="products">
      {products.map((p) => (
        <li key={p.sku}>
          <button className="card product" onClick={() => onOpen(p.sku)}>
            {p.photos[0] ? <img src={p.photos[0]} alt="" loading="lazy" /> : <span className="no-photo">No photo</span>}
            <strong>{p.name}</strong>
            <small className="muted">{[p.category, p.condition].filter(Boolean).join(', ')}</small>
            <span className="price">{amount(p.price)}</span>
            <small>{p.stock > 0 ? `${p.stock} in stock` : 'Sold out'}</small>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The items a referrer chose, shown to people who came through their link. */
export function Picks({ name, products, onOpen }: { name: string; products: Product[]; onOpen: (sku: string) => void }) {
  if (!products.length) return null;
  return (
    <section className="stack">
      <h2>Picks recommended by {name}</h2>
      <ProductList products={products.slice(0, 60)} onOpen={onOpen} />
    </section>
  );
}
