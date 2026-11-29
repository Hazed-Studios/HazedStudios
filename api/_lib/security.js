// Shared helpers for the Vercel API functions.
// Files in folders starting with "_" are not deployed as API routes.

/** Escape user input before putting it inside an HTML email. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Single-line text for email headers / display names (no quotes or line breaks). */
export function cleanHeader(value, max = 80) {
  return String(value ?? '')
    .replace(/[\r\n"<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Trimmed string limited to `max` characters. */
export function clip(value, max = 2000) {
  return String(value ?? '').trim().slice(0, max);
}

export function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '').trim());
}

/**
 * CORS for browsers calling the API from another domain. Only the sites listed
 * in ALLOWED_ORIGINS (env, comma separated) are allowed. Returns true if the
 * request was a preflight that has already been answered.
 */
export function applyCors(req, res) {
  const origin = req.headers.origin;
  const allowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (origin && allowed.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');
  }

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}

/** Visitor IP. x-real-ip is set by Vercel itself, so a client can't fake it. */
function clientIp(req) {
  const real = req.headers['x-real-ip'];
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return String(real || forwarded || req.socket?.remoteAddress || 'unknown');
}

const hits = new Map();

/**
 * Allows `max` requests per IP per `windowMs` for one route. Returns true (and
 * answers 429) when the limit is passed.
 *
 * The counter lives in this function instance's memory, so it stops bursts from
 * one visitor but is not a hard global limit. Keep limits generous: Egyptian
 * mobile networks put many customers behind the same IP.
 */
export function rateLimited(req, res, route, max, windowMs) {
  const now = Date.now();
  if (hits.size > 5000) {
    for (const [k, h] of hits) if (h.resetAt <= now) hits.delete(k);
    if (hits.size > 5000) hits.clear();
  }
  const key = `${route}:${clientIp(req)}`;
  let entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    entry = { count: 0, resetAt: now + windowMs };
    hits.set(key, entry);
  }
  entry.count += 1;
  if (entry.count <= max) return false;
  res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
  res.status(429).json({ error: 'Too many requests, please try again later' });
  return true;
}

const claims = new Map();
const CLAIM_MS = 60 * 60 * 1000;

/**
 * Marks a job (e.g. "flottex:123") as taken so the same order can't create two
 * shipments. Returns false if it was already taken. Call releaseJob() when the
 * job fails so a retry is possible. Per function instance, like rateLimited().
 */
export function claimJob(key) {
  const now = Date.now();
  if (claims.size > 5000) {
    for (const [k, at] of claims) if (now - at > CLAIM_MS) claims.delete(k);
  }
  const at = claims.get(key);
  if (at && now - at < CLAIM_MS) return false;
  claims.set(key, now);
  return true;
}

export function releaseJob(key) {
  claims.delete(key);
}

const digits = (v) => String(v ?? '').replace(/\D/g, '');

/**
 * Makes sure an order really exists before we email it or create a paid
 * courier shipment for it - otherwise anyone could call these endpoints
 * directly and create fake shipments.
 *
 * Needs SUPABASE_SERVICE_ROLE_KEY in the Vercel environment variables
 * (server-side only - never prefix it with VITE_). Without it the check is
 * skipped and a warning is logged, so nothing breaks before it's added.
 *
 * Returns { ok: true } or { ok: false, status, error }.
 */
export async function verifyRecentOrder(orderId, phone, maxAgeMinutes = 30) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.warn('[security] SUPABASE_SERVICE_ROLE_KEY not set - order verification skipped');
    return { ok: true, skipped: true };
  }

  const id = Number(orderId);
  if (!Number.isInteger(id) || id <= 0) {
    return { ok: false, status: 400, error: 'Invalid order id' };
  }

  try {
    const r = await fetch(
      `${url}/rest/v1/orders?id=eq.${id}&select=id,created_at,customers(phone)`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } }
    );
    if (!r.ok) {
      console.error('[security] order lookup failed', r.status, await r.text());
      return { ok: false, status: 502, error: 'Could not verify order' };
    }
    const rows = await r.json();
    const order = Array.isArray(rows) ? rows[0] : null;
    if (!order) return { ok: false, status: 404, error: 'Order not found' };

    const ageMs = Date.now() - new Date(order.created_at).getTime();
    if (!(ageMs >= -60 * 1000 && ageMs <= maxAgeMinutes * 60 * 1000)) {
      return { ok: false, status: 409, error: 'Order is too old to be processed automatically' };
    }

    const savedPhone = digits(order.customers?.phone);
    if (savedPhone && digits(phone).slice(-10) !== savedPhone.slice(-10)) {
      return { ok: false, status: 403, error: 'Order details do not match' };
    }

    return { ok: true };
  } catch (err) {
    console.error('[security] order verification error', err);
    return { ok: false, status: 502, error: 'Could not verify order' };
  }
}
