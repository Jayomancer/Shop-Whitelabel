import config from './_shop.js';
// Share page for product links: /share/<SKU>
// Facebook/Messenger/Viber crawlers don't run JavaScript, so this returns real
// Open Graph tags for the product, then sends people to the store (/?p=<SKU>).
//
// Needs two environment variables in Vercel:
//   SUPABASE_URL        e.g. https://xxxx.supabase.co   (already set for submit-order)
//   SUPABASE_ANON_KEY   the public "anon" key (same one the store page already uses)

const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const SMALL = new Set(['a', 'an', 'and', 'of', 'the', 'in', 'on', 'for', 'to', 'at', 'by', 'with']);
function title(s) {
  s = String(s || '').trim().replace(/\s+/g, ' ');
  if (!s || s !== s.toLowerCase()) return s;
  return s.split(' ').map((w, i) => (i && SMALL.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1))).join(' ');
}
const peso = (n) => new Intl.NumberFormat(config.locale, { style: 'currency', currency: config.currency }).format(Number(n) || 0);

export default async function handler(req, res) {
  if (req.query && req.query.ping) return res.status(200).setHeader('Cache-Control', 'no-store').json({ ok: true });
  const sku = String((req.query && req.query.sku) || '').trim().slice(0, 80);
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = host ? `https://${host}` : '';
  const home = origin + '/';
  const back = (target) => { res.statusCode = 302; res.setHeader('Location', target); res.end(); };
  if (!sku) return back(home);

  // The project URL and anon key are public by design (they already ship inside the store page and only allow
  // reading the public_store_products view), so share links work even before any Vercel env vars are added.
  const base = String(process.env.SUPABASE_URL || config.supabaseUrl).replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY || config.supabaseAnonKey;
  let item = null;
  if (base && key) {
    try {
      const r = await fetch(`${base}/rest/v1/public_store_products?sku=eq.${encodeURIComponent(sku)}&select=sku,name,price,stock,image_url,description&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      if (r.ok) { const rows = await r.json(); item = rows && rows[0]; }
    } catch (e) { /* fall through to a plain redirect */ }
  }
  if (!item) return back(`${home}?p=${encodeURIComponent(sku)}`);

  const name = title(item.name) || 'Product';
  const plain = String(item.description || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
  const stock = parseInt(item.stock, 10) || 0;
  const desc = (plain ? plain.slice(0, 150) + ' · ' : '') + peso(item.price) + (stock > 0 ? ' · In stock' : ' · Sold out');
  const target = `${home}?p=${encodeURIComponent(item.sku)}`;
  // Served as a JPEG by /api/og because WebP photos do not show reliably in Facebook previews.
  const image = String(item.image_url || '').startsWith('https://') ? `${origin}/api/og?sku=${encodeURIComponent(item.sku)}` : new URL(config.logo, `${origin}/`).href;

  const pageUrl = `${origin}/share/${encodeURIComponent(item.sku)}`;
  const photo = String(item.image_url || '').startsWith('https://') ? String(item.image_url) : '';
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name, sku: item.sku,
    description: plain ? plain.slice(0, 500) : name,
    ...(photo ? { image: [photo] } : {}),
    brand: { '@type': 'Brand', name: config.shopName },
    offers: { '@type': 'Offer', url: pageUrl, priceCurrency: config.currency, price: (Number(item.price) || 0).toFixed(2), itemCondition: 'https://schema.org/UsedCondition', availability: stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/SoldOut', seller: { '@type': 'Organization', name: config.shopName } },
  };
  const ldJson = JSON.stringify(ld).replace(/</g, '\\u003c');

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  // A real, readable item page (so Google can list it). People get a clear button into the shop;
  // there is no automatic redirect, which would stop search engines from indexing this page.
  res.status(200).send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(name)} – ${esc(config.shopName)}</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="product"><meta property="og:site_name" content="${esc(config.shopName)}">
<meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${esc(pageUrl)}">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(name)}"><meta name="twitter:image" content="${esc(image)}">
<link rel="canonical" href="${esc(pageUrl)}">
<script type="application/ld+json">${ldJson}</script>
<style>body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;margin:0;background:#f1f5f9;color:${config.theme.primaryDark}}main{max-width:560px;margin:0 auto;padding:20px}.card{background:#fff;border-radius:18px;padding:16px;box-shadow:0 4px 18px rgba(15,23,42,.08)}img{width:100%;max-height:420px;object-fit:contain;border-radius:12px;background:#f8fafc}h1{font-size:20px;margin:14px 0 4px}.p{font-size:20px;font-weight:800;color:${config.theme.primary}}.s{font-size:13px;font-weight:700;color:${stock > 0 ? '#047857' : '#b91c1c'}}.d{font-size:14px;line-height:1.5;color:#475569;margin:10px 0}a.b{display:block;text-align:center;background:${config.theme.primary};color:#fff;text-decoration:none;font-weight:800;padding:14px;border-radius:14px;margin-top:14px}.f{text-align:center;font-size:12px;color:#64748b;margin-top:14px}</style>
</head><body><main><div class="card">
${photo ? `<img src="${esc(photo)}" alt="${esc(name)}">` : ''}
<h1>${esc(name)}</h1><div class="p">${esc(peso(item.price))}</div><div class="s">${stock > 0 ? 'In stock' : 'Sold out'}</div>
${plain ? `<p class="d">${esc(plain.slice(0, 600))}</p>` : ''}
<a class="b" href="${esc(target)}">${stock > 0 ? 'Order this in the shop' : 'See similar items in the shop'}</a>
</div><div class="f">${esc(config.shopName)} · <a href="${esc(home)}">Browse all items</a></div></main></body></html>`);
}
