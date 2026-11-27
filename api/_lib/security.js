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
 * CORS for browsers calling the API from another domain (e.g. the Shopify
 * store). Allowed origins: ALLOWED_ORIGINS env (comma separated) + any
 * *.myshopify.com store. Returns true if the request was a preflight that
 * has already been answered.
 */
export function applyCors(req, res) {
  const origin = req.headers.origin;
  const allowed = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (origin && (allowed.includes(origin) || /^https:\/\/[a-z0-9-]+\.myshopify\.com$/i.test(origin))) {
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
