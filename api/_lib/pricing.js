// Server copy of the checkout pricing rules. Keep in step with
// src/utils/cartUtils.ts (bundle) and src/pages/Checkout.tsx (coupon, shipping).
// The bundle only applies to shirts priced at BUNDLE_PIECE_PRICE.
const BUNDLE_PIECE_PRICE = 700;

const COUPONS = { HS10: 0.1 };

export function poloBundlePrice(qty) {
  if (qty <= 0) return 0;
  const rem = qty % 3;
  return Math.floor(qty / 3) * 1650 + (rem === 2 ? 1200 : rem === 1 ? 700 : 0);
}

export function shippingFee(governorate) {
  const g = String(governorate ?? '').trim().toLowerCase();
  return g === 'cairo' || g === 'giza' ? 80 : 100;
}

/** lines: [{ name, price, qty }] */
export function orderTotal(lines, governorate, coupon) {
  let polos = 0;
  let other = 0;
  for (const { name, price, qty } of lines) {
    const n = String(name ?? '').toLowerCase();
    if ((n.includes('linen') || n.includes('polo')) && Number(price) === BUNDLE_PIECE_PRICE) polos += qty;
    else other += Number(price) * qty;
  }
  const rate = COUPONS[String(coupon ?? '').trim().toUpperCase()] || 0;
  const total = (poloBundlePrice(polos) + other) * (1 - rate) + shippingFee(governorate);
  return Math.round(total * 100) / 100;
}

/**
 * What the customer owes for a saved order, worked out from the database
 * instead of trusting the number sent by the browser.
 *
 * One checkout saves one `orders` row per cart line. All of them are inserted in
 * the same transaction, so they share customer_id and created_at.
 *
 * Returns the amount, null when the service key isn't configured, and throws if
 * the order can't be read or priced.
 */
export async function savedOrderTotal(orderId, coupon) {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;

  const get = async (query) => {
    const r = await fetch(`${url}/rest/v1/orders?${query}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!r.ok) throw new Error(`order lookup failed (${r.status})`);
    return r.json();
  };

  const [order] = await get(`id=eq.${Number(orderId)}&select=customer_id,created_at,governorate`);
  if (!order || order.customer_id == null) throw new Error('order not found');

  const rows = await get(
    `customer_id=eq.${order.customer_id}&created_at=eq.${encodeURIComponent(order.created_at)}&select=size,products(name,price)`
  );
  const lines = rows.map((row) => {
    const qty = Number(/^(\d+)x\s/.exec(row.size || '')?.[1]);
    const price = Number(row.products?.price);
    if (!Number.isInteger(qty) || qty < 1 || !row.products?.name || !Number.isFinite(price)) {
      throw new Error('order line could not be priced');
    }
    return { name: row.products.name, price, qty };
  });
  if (lines.length === 0) throw new Error('order has no lines');

  return orderTotal(lines, order.governorate, coupon);
}
