import config from '../shop.config.js';
// Product thumbnail for link previews: /api/og?sku=<SKU>
// Facebook, Messenger and others do not reliably show WebP pictures, and our product photos are WebP,
// so this converts the product photo to a JPEG (1200x630, picture kept whole) for the share preview.
// If anything goes wrong it falls back to the original picture, then to the shop logo.
import sharp from 'sharp';

const DEFAULT_URL = config.supabaseUrl;
const DEFAULT_KEY = config.supabaseAnonKey;

export default async function handler(req, res) {
  // A relative logo path from shop.config.js is served by this same site.
  const LOGO = new URL(config.logo, `https://${req.headers.host}`).href;
  const sku = String((req.query && req.query.sku) || '').trim().slice(0, 80);
  const base = String(process.env.SUPABASE_URL || DEFAULT_URL).replace(/\/+$/, '');
  const key = process.env.SUPABASE_ANON_KEY || DEFAULT_KEY;
  const fallback = (url) => { res.statusCode = 302; res.setHeader('Location', url || LOGO); res.setHeader('Cache-Control', 'public, s-maxage=300'); res.end(); };
  if (!sku) return fallback(LOGO);

  let imageUrl = '';
  try {
    const r = await fetch(`${base}/rest/v1/public_store_products?sku=eq.${encodeURIComponent(sku)}&select=image_url&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (r.ok) { const rows = await r.json(); imageUrl = String((rows && rows[0] && rows[0].image_url) || ''); }
  } catch (e) { /* use fallback */ }
  // Only fetch pictures hosted on our own Supabase project (stops this being used to fetch arbitrary sites).
  let ok = false;
  try { const u = new URL(imageUrl); ok = u.protocol === 'https:' && u.host === new URL(base).host; } catch (e) { ok = false; }
  if (!ok) return fallback(LOGO);

  try {
    const ir = await fetch(imageUrl);
    if (!ir.ok) throw new Error('image ' + ir.status);
    const input = Buffer.from(await ir.arrayBuffer());
    if (input.length > 12 * 1024 * 1024) throw new Error('too large');
    const jpg = await sharp(input, { failOn: 'none' }).rotate()
      .resize(1200, 630, { fit: 'contain', background: '#f8fbff' })
      .flatten({ background: '#f8fbff' })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
    res.end(jpg);
  } catch (e) {
    console.error('og image failed:', e && e.message);
    fallback(imageUrl);
  }
}
