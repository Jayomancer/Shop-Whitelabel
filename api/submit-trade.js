import { dbRateLimit } from './_guard.js';
import { sendAlert, peso } from './_notify.js';
// Public "Offer a trade" endpoint (EXPERIMENTAL, behind the `trade` feature flag).
// The browser never talks to the database for this: everything is validated here, then
// written with the server key. Images are accepted only as small JPEGs (the page re-encodes
// every photo first, which strips anything hidden inside), checked again here by file signature.
const RATE_WINDOW_MS = 30 * 60 * 1000;
const MAX_PER_WINDOW = 3;
const MAX_IMAGES = 3;
const MAX_IMAGE_BYTES = 450 * 1024;
const buckets = globalThis.__shopTradeBuckets || new Map();
globalThis.__shopTradeBuckets = buckets;

function json(res, status, body) { res.status(status).setHeader('Cache-Control', 'no-store').json(body); }
function ipOf(req) {
  return String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim() || String(req.socket?.remoteAddress || 'unknown');
}
function limited(ip) {
  const now = Date.now();
  const fresh = (buckets.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  if (fresh.length >= MAX_PER_WINDOW) { buckets.set(ip, fresh); return true; }
  fresh.push(now); buckets.set(ip, fresh);
  if (buckets.size > 5000) for (const [k, v] of buckets) if (!v.some((t) => now - t < RATE_WINDOW_MS)) buckets.delete(k);
  return false;
}
function clean(v, max) {
  if (v == null) return '';
  return String(v).replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

export const config = { api: { bodyParser: { sizeLimit: '2mb' } } };

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return json(res, 405, { error: 'Method not allowed.' }); }

  const norm = (v) => String(v || '').trim().replace(/\/+$/, '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const allowed = String(process.env.PUBLIC_STORE_ORIGIN || '').split(',').map(norm).filter(Boolean);
  if (host) allowed.push(norm('https://' + host));
  if (!allowed.includes(norm(req.headers.origin))) return json(res, 403, { error: 'Request origin is not allowed.' });
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) return json(res, 415, { error: 'Unsupported request type.' });

  const b = req.body && typeof req.body === 'object' ? req.body : {};
  if (clean(b.honeypot, 50)) return json(res, 400, { error: 'Unable to send this offer.' });
  if (limited(ipOf(req))) return json(res, 429, { error: 'Too many offers from this connection. Please try again later or message us on Messenger.' });

  const name = clean(b.name, 80);
  const phone = clean(b.phone, 30).replace(/[^0-9+()\-\s]/g, '');
  const facebook = clean(b.facebook, 200);
  const sku = clean(b.sku, 60);
  const offer = clean(b.offer, 1000);
  const value = Math.max(0, Math.min(10000000, Number(b.value) || 0));
  if (name.length < 2 || offer.length < 5 || !sku) return json(res, 400, { error: 'Please fill in your name and what you would like to trade.' });
  if (phone.replace(/\D/g, '').length < 7 && facebook.length < 3) return json(res, 400, { error: 'Please add a phone number or a Facebook name/link so we can reach you.' });
  if (facebook && (/^\s*[a-z][a-z0-9+.-]*:(?!\/\/)/i.test(facebook) || /^(?!https?:)[a-z][a-z0-9+.-]*:\/\//i.test(facebook) || !/^[\w .\-\/:@?=&%+~#]+$/i.test(facebook))) return json(res, 400, { error: 'That Facebook name or link looks odd. Please check it.' });

  const url = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) {
    const why = !url && !key ? 'url+key' : !url ? 'url' : 'key';
    console.error('submit-trade: missing server setting ->', why);
    return json(res, 500, { error: 'Trade offers are temporarily unavailable. Please try again later.' });
  }
  const H = { apikey: key, Authorization: `Bearer ${key}` };
  // Shared limit that survives restarts: 1 offer per minute and 4 per hour per connection.
  if (await dbRateLimit({ url, key, bucket: 'trade', ip: ipOf(req), rules: [{ windowSec: 60, max: 1 }, { windowSec: 3600, max: 4 }] })) {
    return json(res, 429, { error: 'Too many offers from this connection. Please try again in a few minutes or message us on Messenger.' });
  }

  // Kill switch: the superadmin flag must be ON (it is OFF by default while experimental).
  try {
    const f = await fetch(`${url}/rest/v1/app_feature_flags?key=eq.trade&select=enabled&limit=1`, { headers: { ...H, Accept: 'application/json' } });
    const rows = f.ok ? await f.json().catch(() => []) : [];
    if (!rows[0] || rows[0].enabled !== true) return json(res, 503, { error: 'Trade offers are not open right now. Please message us on Messenger.' });
  } catch (_) { return json(res, 503, { error: 'Trade offers are not open right now.' }); }

  // The item must exist; we copy its name and price ourselves instead of trusting the browser.
  let item = null;
  try {
    const r = await fetch(`${url}/rest/v1/public_store_products?sku=eq.${encodeURIComponent(sku)}&select=sku,name,price&limit=1`, { headers: { ...H, Accept: 'application/json' } });
    item = r.ok ? (await r.json().catch(() => []))[0] : null;
  } catch (_) {}
  if (!item) return json(res, 400, { error: 'That item could not be found.' });

  // Double-tap / repeat protection: the same person sending the same offer for the same item
  // within 10 minutes is treated as already received (no duplicate row, no extra photos).
  try {
    const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const q = `${url}/rest/v1/trade_offers?sku=eq.${encodeURIComponent(item.sku)}&name=eq.${encodeURIComponent(name)}&offer=eq.${encodeURIComponent(offer)}&created_at=gte.${encodeURIComponent(since)}&select=id&limit=1`;
    const d = await fetch(q, { headers: { ...H, Accept: 'application/json' } });
    const hit = d.ok ? await d.json().catch(() => []) : [];
    if (hit.length) return json(res, 200, { ok: true });
  } catch (_) {}

  // Photos: JPEG only, checked by signature, small, at most three.
  const imgs = Array.isArray(b.images) ? b.images.slice(0, MAX_IMAGES) : [];
  const files = [];
  for (const d of imgs) {
    const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(d || ''));
    if (!m) return json(res, 400, { error: 'Photos must be JPEG pictures.' });
    const buf = Buffer.from(m[1], 'base64');
    if (buf.length < 500 || buf.length > MAX_IMAGE_BYTES) return json(res, 400, { error: 'A photo is too large. Please use smaller pictures.' });
    if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) return json(res, 400, { error: 'One of the files is not a real picture.' });
    files.push(buf);
  }

  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const paths = [];
  try {
    for (let i = 0; i < files.length; i++) {
      const p = `${new Date().toISOString().slice(0, 10)}/${stamp}-${i + 1}.jpg`;
      const up = await fetch(`${url}/storage/v1/object/trade-offers/${p}`, { method: 'POST', headers: { ...H, 'Content-Type': 'image/jpeg', 'x-upsert': 'false' }, body: files[i] });
      if (!up.ok) throw new Error('upload ' + up.status + ' ' + (await up.text().catch(() => '')).slice(0, 200));
      paths.push(p);
    }
    const ins = await fetch(`${url}/rest/v1/trade_offers`, {
      method: 'POST',
      headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ sku: item.sku, item_name: clean(item.name, 200), item_price: Number(item.price) || 0, name, phone, facebook, offer, offer_value: value, images: paths }),
    });
    if (!ins.ok) throw new Error('insert ' + ins.status + ' ' + (await ins.text().catch(() => '')).slice(0, 200));
  } catch (e) {
    console.error('trade offer failed', e && e.message);
    return json(res, 500, { error: 'We could not send your offer. Please try again or message us on Messenger.' });
  }
  await sendAlert({
    url, key,
    subject: `New trade offer for ${item.name || item.sku}`,
    rows: [['Item wanted', clean(item.name, 200) ? `${clean(item.name, 200)} (${item.sku})` : item.sku], ['From', name], ['Phone', phone], ['Facebook', facebook], ['Offer', offer], ['Their estimate', value > 0 ? peso(value) : ''], ['Photos', files.length ? String(files.length) : '']],
    link: `https://${String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim()}/trade-offers`,
  });
  return json(res, 200, { ok: true });
}
