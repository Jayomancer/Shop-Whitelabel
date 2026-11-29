import config from '../shop.config.js';
// /sitemap.xml: the home page plus one URL per public item (/share/<SKU>), so Google can find every item.
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export default async function handler(req, res) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const origin = host ? `https://${host}` : '';
  const base = String(process.env.SUPABASE_URL || config.supabaseUrl).replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY || config.supabaseAnonKey;
  let rows = [];
  try {
    const r = await fetch(`${base}/rest/v1/public_store_products?select=sku&order=sku.asc&limit=5000`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (r.ok) rows = await r.json();
  } catch (_) { /* serve just the home page */ }
  const urls = [`${origin}/`].concat((rows || []).filter((x) => x && x.sku).map((x) => `${origin}/share/${encodeURIComponent(x.sku)}`));
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
  res.status(200).send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(u)}</loc></url>`).join('\n')}\n</urlset>`);
}
