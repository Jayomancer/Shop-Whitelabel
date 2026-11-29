import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import shop from '@shop';
import { feedSrc } from '../core/live';
import { color, LANDING_TYPES, link, list, num, obj, text, textOn, type Json } from '../core/page';
import { sortProducts, type Product } from '../core/store';
import { amount } from '../ui/money';

interface Props {
  config: Json;
  products: Product[];
  /** Facebook page whose posts are shown at the end. Blank hides them. */
  feed?: string;
  /** Called for visit counts. Left out in the designer preview. */
  onEvent?: (event: string, section?: string) => void;
}

export function Landing({ config, products, feed, onEvent }: Props) {
  const landing = obj(config.landing);
  const theme = obj(landing.theme);
  const contact = obj(landing.contact);
  const brand = obj(landing.brand);
  const button = obj(landing.mainBtn);
  const name = text(brand.name, shop.name);
  const sections = list(landing.sections).filter((s) => s.enabled !== false && String(s.type) in LANDING_TYPES);
  const root = useRef<HTMLDivElement>(null);

  const p = color(theme.p, shop.theme.primary);
  const a = color(theme.a, shop.theme.accent);
  const style = {
    '--lp': p, '--lp-on': textOn(p), '--la': a, '--la-on': textOn(a),
    '--lbg': color(theme.bg, '#f2f8fc'), '--ltx': color(theme.tx, shop.theme.primaryDark), '--lsf': color(theme.sf, '#ffffff'),
    '--lr': `${num(theme.r, 18, 0, 40)}px`,
  } as CSSProperties;

  // Count which sections visitors actually reach.
  const track = useRef(onEvent);
  track.current = onEvent;
  const tracking = !!onEvent;
  useEffect(() => {
    if (!tracking || !root.current || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        track.current?.('section', (entry.target as HTMLElement).dataset.type);
      }
    }, { threshold: 0.35 });
    root.current.querySelectorAll('[data-type]').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [tracking, sections.length]);

  const available = sortProducts(products.filter((x) => x.stock > 0), 'newest');
  const shopLink = (label: string, category = '', className = 'l-button') => (
    <Link className={className} to={`/?shop=1${category ? `&cat=${encodeURIComponent(category)}` : ''}`} onClick={() => onEvent?.('shop')}>{label}</Link>
  );
  const outside = (href: string, label: string, event?: string) =>
    href && <a className="l-button alt" href={href} target="_blank" rel="noopener noreferrer" onClick={() => event && onEvent?.(event)}>{label}</a>;
  const toVisit = () => root.current?.querySelector('[data-type="visit"]')?.scrollIntoView({ behavior: 'smooth' });

  function render(s: Json) {
    const title = text(s.title);
    const head = (
      <>
        {title && <h2>{title}</h2>}
        {text(s.sub) && <p>{text(s.sub)}</p>}
      </>
    );
    switch (s.type) {
      case 'hero': {
        const picture = link(s.image) || available.find((x) => x.photos[0])?.photos[0] || shop.heroImage;
        return (
          <div className={theme.hero === 'center' ? 'l-hero center' : 'l-hero'}>
            <div>
              {text(s.eyebrow) && <p className="l-eyebrow">{text(s.eyebrow)}</p>}
              <h1>{text(s.headline, name)}</h1>
              {text(s.sub) && <p>{text(s.sub)}</p>}
              <div className="l-row">
                {text(s.btn1) && shopLink(text(s.btn1))}
                {text(s.btn2) && sections.some((x) => x.type === 'visit') && <button type="button" className="l-button alt" onClick={toVisit}>{text(s.btn2)}</button>}
              </div>
            </div>
            <img src={picture} alt="" />
          </div>
        );
      }
      case 'ticker': {
        const words = text(s.text).split('•').map((w) => w.trim()).filter(Boolean);
        return words.length ? <div className="l-ticker"><div>{[0, 1].map((copy) => <span key={copy} aria-hidden={copy === 1}>{words.join('  ✦  ')}  ✦  </span>)}</div></div> : null;
      }
      case 'featured': {
        const chosen = s.mode === 'category' && text(s.category) ? available.filter((x) => x.categories.includes(text(s.category))) : available;
        return (
          <>
            {head}
            {chosen.length ? (
              <ul className="l-grid">
                {chosen.slice(0, num(s.limit, 8, 4, 12)).map((x) => (
                  <li key={x.sku}>
                    <Link className="l-card" to={`/?p=${encodeURIComponent(x.sku)}`} onClick={() => onEvent?.('shop')}>
                      {x.photos[0] ? <img src={x.photos[0]} alt="" loading="lazy" /> : <span className="no-photo">No photo</span>}
                      <strong>{x.name}</strong>
                      <span>{amount(x.price)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p>New items will appear here.</p>}
          </>
        );
      }
      case 'categories': {
        const counts = new Map<string, number>();
        for (const x of available) for (const c of x.categories) counts.set(c, (counts.get(c) ?? 0) + 1);
        const top = [...counts].sort((x, y) => y[1] - x[1]).slice(0, num(s.limit, 8, 3, 16));
        return <>{head}<div className="l-row">{top.map(([c, n]) => <span key={c}>{shopLink(`${c} (${n})`, c, 'l-button alt')}</span>)}</div></>;
      }
      case 'highlights':
      case 'steps':
        return (
          <>
            {head}
            <ul className="l-grid wide">
              {list(s.items).filter((i) => text(i.title) || text(i.text)).map((i, n) => (
                <li className="l-card" key={n}>
                  <span className="l-mark">{s.type === 'steps' ? n + 1 : text(i.icon, '★')}</span>
                  <strong>{text(i.title)}</strong>
                  <span>{text(i.text)}</span>
                </li>
              ))}
            </ul>
          </>
        );
      case 'reviews': {
        const reviews = list(s.items).filter((i) => text(i.text));
        return reviews.length ? (
          <>
            {head}
            <ul className="l-grid wide">
              {reviews.map((i, n) => (
                <li className="l-card" key={n}>
                  <span aria-label={`${num(i.stars, 5, 1, 5)} out of 5 stars`}>{'★'.repeat(num(i.stars, 5, 1, 5))}</span>
                  <span>{text(i.text)}</span>
                  <strong>{[text(i.name), text(i.from)].filter(Boolean).join(', ')}</strong>
                </li>
              ))}
            </ul>
          </>
        ) : null;
      }
      case 'about':
        return (
          <div className="l-hero">
            <div>{title && <h2>{title}</h2>}<p className="description">{text(s.text)}</p></div>
            {link(s.image) && <img src={link(s.image)} alt="" loading="lazy" />}
          </div>
        );
      case 'gallery': {
        const images = (Array.isArray(s.images) ? s.images : []).map(link).filter(Boolean);
        return images.length ? <>{head}<ul className="l-grid">{images.map((url) => <li key={url}><img src={url} alt="" loading="lazy" /></li>)}</ul></> : null;
      }
      case 'visit': {
        const phone = text(contact.phone);
        const rows: [string, string][] = [['Address', text(contact.address)], ['Hours', text(contact.hours)], ['Email', text(contact.email)]];
        return (
          <div className="l-hero">
            <div>
              {head}
              <dl className="l-info">
                {rows.filter(([, v]) => v).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
                {phone && <div><dt>Phone</dt><dd><a href={`tel:${phone.replace(/[^\d+]/g, '')}`} onClick={() => onEvent?.('call')}>{phone}</a></dd></div>}
              </dl>
              <div className="l-row">
                {outside(link(contact.messenger), 'Message us', 'messenger')}
                {outside(link(contact.facebook), 'Facebook')}
                {outside(link(contact.instagram), 'Instagram')}
                {outside(link(contact.tiktok), 'TikTok')}
                {outside(link(contact.mapUrl), 'Get directions', 'directions')}
              </div>
            </div>
            {text(contact.mapQuery) && <iframe title="Map" loading="lazy" src={`https://www.google.com/maps?q=${encodeURIComponent(text(contact.mapQuery))}&output=embed`} />}
          </div>
        );
      }
      case 'cta':
        return <div className="l-center">{title && <h2>{title}</h2>}{text(s.text) && <p>{text(s.text)}</p>}{shopLink(text(s.btn, 'Shop now'))}</div>;
      default:
        return null;
    }
  }

  const messenger = button.mode === 'messenger' ? link(contact.messenger) : '';
  return (
    <div className="landing" style={style} ref={root}>
      <header>
        <img src={link(brand.logo) || shop.logo} alt="" />
        <strong>{name}</strong>
        {shopLink('Shop')}
      </header>
      {sections.map((s, i) => {
        const content = render(s);
        return content && <section key={text(s.id, String(i))} data-type={String(s.type)} className={`l-${String(s.type)}`}>{content}</section>;
      })}
      {!sections.length && <section><p>No sections yet.</p></section>}
      {feed && (
        <section className="l-feed">
          <h2>Latest from our page</h2>
          <iframe title="Facebook page posts" loading="lazy" src={feedSrc(feed)} />
        </section>
      )}
      <footer><Link to="/login">Staff sign in</Link></footer>
      {button.mode !== 'off' &&
        (messenger ? (
          <a className="l-button l-main" href={messenger} target="_blank" rel="noopener noreferrer" onClick={() => onEvent?.('main', 'messenger')}>{text(button.text, 'Message us')}</a>
        ) : (
          <Link className="l-button l-main" to="/?shop=1" onClick={() => onEvent?.('main', 'shop')}>{text(button.text, 'Shop now')}</Link>
        ))}
    </div>
  );
}
