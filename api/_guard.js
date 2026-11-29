// Shared, database-backed rate limit. Unlike the in-memory limits it survives server restarts and is
// shared by every server instance. It is "fail open": if the table is missing (SQL not run yet) or
// Supabase hiccups, the request is allowed and the in-memory limit still applies.
import { createHash } from 'node:crypto';

// rules: [{ windowSec, max }] - a request is blocked if ANY window is already at its max.
export async function dbRateLimit({ url, key, bucket, ip, rules }) {
  try {
    const base = `${String(url).replace(/\/+$/, '')}/rest/v1/api_rate_log`;
    const H = { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' };
    const ipHash = createHash('sha256').update(`${ip}|${String(key).slice(-12)}`).digest('hex').slice(0, 32);
    const longest = Math.max(...rules.map((r) => r.windowSec));
    const since = new Date(Date.now() - longest * 1000).toISOString();
    const q = `${base}?bucket=eq.${encodeURIComponent(bucket)}&ip_hash=eq.${ipHash}&created_at=gte.${encodeURIComponent(since)}&select=created_at&order=created_at.desc&limit=100`;
    const r = await fetch(q, { headers: H });
    if (!r.ok) return false; // table missing or error: fail open
    const rows = await r.json();
    const now = Date.now();
    for (const rule of rules) {
      const n = rows.filter((x) => now - new Date(x.created_at).getTime() < rule.windowSec * 1000).length;
      if (n >= rule.max) return true;
    }
    await fetch(base, { method: 'POST', headers: { ...H, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ bucket, ip_hash: ipHash }) });
    // Housekeeping: now and then drop rows older than a day.
    if (Math.random() < 0.02) fetch(`${base}?created_at=lt.${encodeURIComponent(new Date(now - 864e5).toISOString())}`, { method: 'DELETE', headers: H }).catch(() => {});
    return false;
  } catch (_) {
    return false;
  }
}
