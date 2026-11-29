import { dbRateLimit } from './_guard.js';
import { sendAlert, peso } from './_notify.js';
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_REQUESTS_PER_WINDOW = 3;
const IDEMPOTENCY_WINDOW_MS = 10 * 60 * 1000;

// Warm-instance stores. Idempotency is intentionally scoped to the server instance;
// the existing persistent anti-abuse controls remain unchanged.
const buckets = globalThis.__shopRateBuckets || new Map();
const idempotencyStore = globalThis.__shopIdempotencyStore || new Map();
globalThis.__shopRateBuckets = buckets;
globalThis.__shopIdempotencyStore = idempotencyStore;

function json(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
}

function getClientIp(req) {
  const forwarded = String(req.headers['x-vercel-forwarded-for'] || req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return forwarded || String(req.socket?.remoteAddress || 'unknown');
}

function rateLimited(ip) {
  const now = Date.now();
  const current = buckets.get(ip) || [];
  const fresh = current.filter((t) => now - t < RATE_WINDOW_MS);
  if (fresh.length >= MAX_REQUESTS_PER_WINDOW) {
    buckets.set(ip, fresh);
    return true;
  }
  fresh.push(now);
  buckets.set(ip, fresh);
  if (buckets.size > 5000) {
    for (const [key, times] of buckets) {
      if (!times.some((t) => now - t < RATE_WINDOW_MS)) buckets.delete(key);
    }
  }
  return false;
}

function origin_for_link(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  return host ? `https://${host}/` : '';
}

function cleanText(value, max) {
  if (value == null) return '';
  // Strip angle brackets and control characters: names, phones and addresses never need
  // them, and it keeps markup out of the admin screens even if one is missed there.
  return String(value).replace(/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
}

function validIdempotencyKey(value) {
  return typeof value === 'string' &&
    value.length >= 16 &&
    value.length <= 128 &&
    /^[A-Za-z0-9._:-]+$/.test(value);
}

function pruneIdempotency(now) {
  if (idempotencyStore.size <= 5000) return;
  for (const [key, entry] of idempotencyStore) {
    if (now - entry.createdAt >= IDEMPOTENCY_WINDOW_MS && !entry.pending) {
      idempotencyStore.delete(key);
    }
  }
}

function validItems(items) {
  if (!Array.isArray(items) || items.length < 1 || items.length > 50) return false;
  return items.every((item) => {
    const sku = cleanText(item?.sku, 120);
    const quantity = Number(item?.quantity);
    return sku.length > 0 && Number.isInteger(quantity) && quantity >= 1 && quantity <= 1000;
  });
}

// Referral tracking. Runs AFTER the order exists and never blocks or fails an order.
// Reward amounts come from the database (never from the browser) and only for items the
// referral link was set up for. Rows are keyed (order, link, sku) so a replay cannot double count.
async function recordReferral(baseUrl, key, code, orderId, orderNo) {
  const H = { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' };
  const rest = `${baseUrl.replace(/\/$/, '')}/rest/v1`;
  const lr = await fetch(`${rest}/referral_links?code=eq.${encodeURIComponent(code)}&active=eq.true&select=id&limit=1`, { headers: H });
  if (!lr.ok) return;
  const link = (await lr.json().catch(() => []))[0];
  if (!link) return;
  const or = await fetch(`${rest}/online_order_items?order_id=eq.${encodeURIComponent(orderId)}&select=sku,quantity`, { headers: H });
  if (!or.ok) return;
  const lines = await or.json().catch(() => []);
  if (!Array.isArray(lines) || !lines.length) return;
  const ir = await fetch(`${rest}/referral_items?link_id=eq.${encodeURIComponent(link.id)}&select=sku,reward`, { headers: H });
  if (!ir.ok) return;
  const rewards = new Map((await ir.json().catch(() => [])).map((r) => [String(r.sku), Number(r.reward) || 0]));
  const bySku = new Map();
  for (const l of lines) {
    const sku = String(l.sku);
    if (!rewards.has(sku)) continue;
    bySku.set(sku, (bySku.get(sku) || 0) + (Number(l.quantity) || 0));
  }
  const rows = [...bySku].filter(([, q]) => q > 0).map(([sku, qty]) => ({
    link_id: link.id, order_id: orderId, order_no: orderNo || null, sku, qty,
    reward_each: rewards.get(sku), reward_total: Math.round(rewards.get(sku) * qty * 100) / 100,
  }));
  if (!rows.length) return;
  await fetch(`${rest}/referral_conversions?on_conflict=order_id,link_id,sku`, {
    method: 'POST',
    headers: { ...H, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify(rows),
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return json(res, 405, { error: 'Method not allowed.' });
  }

  // Only the store's own pages may place orders. PUBLIC_STORE_ORIGIN may list several
  // origins separated by commas; if it is unset we fall back to this request's own host,
  // so the check is always on. A missing Origin header is refused too (browsers always send it on POST).
  const norm = (v) => String(v || '').trim().replace(/\/+$/, '').toLowerCase();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const allowed = String(process.env.PUBLIC_STORE_ORIGIN || '').split(',').map(norm).filter(Boolean);
  if (host) allowed.push(norm('https://' + host));
  const origin = norm(req.headers.origin);
  if (!origin || !allowed.includes(origin)) {
    return json(res, 403, { error: 'Request origin is not allowed.' });
  }
  if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/json')) {
    return json(res, 415, { error: 'Unsupported request type.' });
  }

  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const idempotencyKey = cleanText(body.idempotency_key, 128);
  if (!validIdempotencyKey(idempotencyKey)) {
    return json(res, 400, { error: 'Unable to submit this order request.' });
  }

  const now = Date.now();
  const existing = idempotencyStore.get(idempotencyKey);
  if (existing && now - existing.createdAt < IDEMPOTENCY_WINDOW_MS) {
    if (existing.pending) {
      try {
        const replay = await existing.pending;
        return json(res, replay.status, replay.body);
      } catch (_) {
        idempotencyStore.delete(idempotencyKey);
      }
    } else {
      return json(res, existing.status, existing.body);
    }
  }
  pruneIdempotency(now);

  // Rate limit only genuinely new checkout attempts. A legitimate retry using the
  // same idempotency key can replay the original result without consuming a slot.
  const ip = getClientIp(req);
  if (rateLimited(ip)) {
    return json(res, 429, { error: 'Too many order attempts. Please wait a few minutes and try again.' });
  }

  const name = cleanText(body.name, 120);
  const phone = cleanText(body.phone, 40);
  const email = cleanText(body.email, 160);
  const address = cleanText(body.address, 500);
  const notes = cleanText(body.notes, 500);
  const honeypot = cleanText(body.honeypot, 200);
  const referralCode = cleanText(body.referral_code, 32).toUpperCase();
  const referralOk = /^[A-Z0-9]{4,16}$/.test(referralCode);
  const items = body.items;

  // Silent honeypot rejection avoids telling automated clients which field caught them.
  if (honeypot) return json(res, 400, { error: 'Unable to submit this order.' });

  if (name.length < 2 || phone.length < 5 || address.length < 5 || !validItems(items)) {
    return json(res, 400, { error: 'Please check your order details and try again.' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseSecret = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !supabaseSecret) {
    console.error('Phase 39 server configuration is incomplete.');
    return json(res, 500, { error: 'Order service is temporarily unavailable.' });
  }

  // Shared limit that survives restarts: at most 1 order every 20 seconds and 5 per 10 minutes per connection.
  if (await dbRateLimit({ url: supabaseUrl, key: supabaseSecret, bucket: 'order', ip, rules: [{ windowSec: 20, max: 1 }, { windowSec: 600, max: 5 }] })) {
    return json(res, 429, { error: 'Too many order attempts. Please wait a minute and try again.' });
  }

  // Superadmin kill switch: when the storefront flag is OFF, refuse orders here too, so
  // switching it off cannot be bypassed by calling this endpoint directly. If the flag
  // table is missing or unreachable we carry on (the store keeps working).
  try {
    const f = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/app_feature_flags?key=eq.storefront&select=enabled&limit=1`, {
      headers: { apikey: supabaseSecret, Authorization: `Bearer ${supabaseSecret}`, Accept: 'application/json' },
    });
    if (f.ok) {
      const rows = await f.json().catch(() => []);
      if (Array.isArray(rows) && rows[0] && rows[0].enabled === false) {
        return json(res, 503, { error: 'Online ordering is paused right now. Please message us on Messenger.' });
      }
    }
  } catch (_) { /* fail open */ }

  try {
    const rpcPromise = (async () => {
      const rpcResponse = await fetch(`${supabaseUrl.replace(/\/$/, '')}/rest/v1/rpc/submit_public_order`, {
        method: 'POST',
        headers: {
          apikey: supabaseSecret,
          Authorization: `Bearer ${supabaseSecret}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          p_customer_name: name,
          p_phone: phone,
          p_email: email || null,
          p_address: address,
          p_notes: notes || null,
          p_items: items,
          p_idempotency_key: idempotencyKey,
        }),
      });

      const rpcData = await rpcResponse.json().catch(() => null);
      if (!rpcResponse.ok) {
        console.error('Supabase public order RPC failed:', rpcResponse.status, rpcData);
        // Only RAISE EXCEPTION messages (P0001) are written for customers; anything else stays generic.
        const message = (rpcData?.code === 'P0001' && typeof rpcData?.message === 'string')
          ? rpcData.message.slice(0, 200)
          : 'We could not submit the order request. Please try again.';
        return { status: 400, body: { error: message } };
      }

      // A database trigger replaces the order number with a short one when the row is saved, so the number the
      // function returns is not the stored one. Read the real number back so customers see (and can track) it.
      let finalOrderNo = rpcData?.order_no;
      if (rpcData?.order_id) {
        try {
          const nr = await fetch(`${String(supabaseUrl).replace(/\/+$/, '')}/rest/v1/online_orders?id=eq.${encodeURIComponent(rpcData.order_id)}&select=order_no&limit=1`, {
            headers: { apikey: supabaseSecret, Authorization: `Bearer ${supabaseSecret}` },
          });
          if (nr.ok) { const rows = await nr.json(); if (rows && rows[0] && rows[0].order_no) finalOrderNo = rows[0].order_no; }
        } catch (e) { console.error('Could not read back the stored order number:', e); }
      }

      if (referralOk && rpcData?.order_id) {
        try { await recordReferral(supabaseUrl, supabaseSecret, referralCode, rpcData.order_id, finalOrderNo); }
        catch (e) { console.error('Referral tracking failed (order kept):', e); }
      }

      // Tell the shop about the new order by email (never blocks or fails the order).
      await sendAlert({
        url: supabaseUrl, key: supabaseSecret,
        subject: `New order ${finalOrderNo || ''}`.trim(),
        rows: [['Order', finalOrderNo], ['Customer', name], ['Phone', phone], ['Address', address], ['Items', Array.isArray(items) ? items.map((i) => `${i.quantity || 1} × ${i.sku || 'item'}`).join('\n') : ''], ['Total', rpcData?.total != null ? peso(rpcData.total) : ''], ['Notes', notes]],
        link: origin_for_link(req),
      });

      return {
        status: 200,
        body: {
          order_id: rpcData?.order_id,
          order_no: finalOrderNo,
          total: rpcData?.total,
          status: rpcData?.status,
          fulfillment_status: rpcData?.fulfillment_status,
        },
      };
    })();

    idempotencyStore.set(idempotencyKey, {
      createdAt: now,
      pending: rpcPromise,
    });

    const result = await rpcPromise;

    // Only cache successful order creation. Failed attempts are removed so a
    // legitimate customer can retry with the same key after a transient failure.
    if (result.status === 200) {
      idempotencyStore.set(idempotencyKey, {
        createdAt: now,
        pending: null,
        status: result.status,
        body: result.body,
      });
    } else {
      idempotencyStore.delete(idempotencyKey);
    }

    return json(res, result.status, result.body);
  } catch (error) {
    idempotencyStore.delete(idempotencyKey);
    console.error('Phase 39 order endpoint error:', error);
    return json(res, 500, { error: 'We could not submit the order request. Please try again.' });
  }
}
