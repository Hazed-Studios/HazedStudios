/**
 * Every number shown in the admin panel is worked out here, from the rows
 * loaded from the database.
 *
 * One checkout saves one `orders` row per cart line, so a row is NOT an order:
 * lines of the same checkout share customer_id and created_at. The pieces are
 * inside the size text ("2x M (Baby Blue)"), there is no quantity column.
 */
import { getPoloBundlePrice } from '../../utils/cartUtils.ts';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = any;

/** Statuses that count as a sale. Pending isn't confirmed yet, Cancelled never was. */
export const SOLD = ['Confirmed', 'Shipped', 'Delivered'];
const isSold = (o: Row) => SOLD.includes(o.status);
const SALE_PRICE = 700;

export const parseLine = (o: Row): { qty: number; size: string } => {
  const match = /^(\d+)x\s+(\S+)/.exec(o.size || '');
  return { qty: match ? parseInt(match[1], 10) : 1, size: match ? match[2] : o.size || 'Unknown' };
};

export const orderKey = (o: Row): string =>
  o.customer_id == null ? `row:${o.id}` : `${o.customer_id}|${o.created_at}`;

const productName = (o: Row): string => o.products?.name || 'Unknown';
const isPolo = (o: Row): boolean => /linen|polo/i.test(productName(o));
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * What each line really sold for, by row id.
 *
 * Until 29 Nov 2026 the database saved every line at 700 x pieces and ignored
 * the bundle offer the customer actually got. Checkouts of 2+ pieces saved that
 * way are shown at the bundle price. Everything else is shown as saved.
 */
export const realTotals = (orders: Row[]): Map<number, number> => {
  const groups = new Map<string, Row[]>();
  orders.forEach((o) => {
    const key = orderKey(o);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(o);
  });

  const totals = new Map<number, number>();
  groups.forEach((lines) => {
    const polos = lines.filter(isPolo);
    const pieces = polos.reduce((n, o) => n + parseLine(o).qty, 0);
    const bundleIgnored =
      pieces >= 2 && polos.every((o) => Number(o.total_price) === SALE_PRICE * parseLine(o).qty);
    const unit = bundleIgnored ? getPoloBundlePrice(pieces) / pieces : 0;
    lines.forEach((o) => {
      const saved = Number(o.total_price) || 0;
      totals.set(o.id, bundleIgnored && isPolo(o) ? round2(unit * parseLine(o).qty) : saved);
    });
  });
  return totals;
};

const sourceOf = (o: Row): string => {
  const attr = o.attribution || {};
  const source =
    attr.utm_source ||
    (attr.fbclid
      ? 'Facebook/Instagram (unlabeled ad)'
      : attr.ttclid
        ? 'TikTok (unlabeled ad)'
        : attr.gclid
          ? 'Google (unlabeled ad)'
          : 'Direct / Unknown');
  return `${source}${attr.utm_campaign ? ` — ${attr.utm_campaign}` : ''}`;
};

const sumSizes = (sizes: Record<string, unknown> | undefined): number =>
  Object.values(sizes || {}).reduce<number>((s, q) => s + (Number(q) || 0), 0);

export const stockOf = (p: Row): number => sumSizes(p.size_stock);

/** Pieces there were after the last time stock was set (never below what is left). */
export const capacityOf = (p: Row): number =>
  Object.entries(p.size_stock || {}).reduce(
    (s, [size, q]) => s + Math.max(Number(q) || 0, Number(p.size_capacity?.[size]) || 0),
    0
  );

export const computeStats = (orders: Row[], customers: Row[], products: Row[], now: Date = new Date()) => {
  const totals = realTotals(orders);
  const value = (o: Row) => totals.get(o.id) || 0;
  const sold = orders.filter(isSold);
  const revenue = (rows: Row[]) => round2(rows.reduce((s, o) => s + value(o), 0));
  const pieces = (rows: Row[]) => rows.reduce((s, o) => s + parseLine(o).qty, 0);
  const countOrders = (rows: Row[]) => new Set(rows.map(orderKey)).size;

  const byProduct: Record<string, { count: number; rev: number }> = {};
  const bySize: Record<string, number> = {};
  const bySource: Record<string, { keys: Set<string>; revenue: number }> = {};
  const soldByProductSize: Record<string, number> = {};
  sold.forEach((o) => {
    const { qty, size } = parseLine(o);
    const name = productName(o);
    byProduct[name] = byProduct[name] || { count: 0, rev: 0 };
    byProduct[name].count += qty;
    byProduct[name].rev = round2(byProduct[name].rev + value(o));
    bySize[size] = (bySize[size] || 0) + qty;
    const source = sourceOf(o);
    bySource[source] = bySource[source] || { keys: new Set(), revenue: 0 };
    bySource[source].keys.add(orderKey(o));
    bySource[source].revenue = round2(bySource[source].revenue + value(o));
    const key = `${o.product_id}|${size}`;
    soldByProductSize[key] = (soldByProductSize[key] || 0) + qty;
  });

  const firstSale = sold.length ? Math.min(...sold.map((o) => new Date(o.created_at).getTime())) : now.getTime();
  const daysSinceLaunch = Math.max(1, (now.getTime() - firstSale) / 86400000);

  const restock = products
    .flatMap((p) =>
      Object.entries(p.size_stock || {}).map(([size, stock]) => {
        const units = soldByProductSize[`${p.id}|${size}`] || 0;
        const velocity = units / daysSinceLaunch;
        const currentStock = Number(stock) || 0;
        return {
          product: p.name as string,
          size,
          sold: units,
          velocity,
          currentStock,
          daysLeft: currentStock === 0 ? 0 : velocity > 0 ? Math.round(currentStock / velocity) : null,
        };
      })
    )
    .sort((a, b) => (a.daysLeft === null ? 1 : b.daysLeft === null ? -1 : a.daysLeft - b.daysLeft));

  const customersWithStats = customers.map((c) => {
    const placed = orders.filter((o) => o.customer_id === c.id && o.status !== 'Cancelled');
    const last = placed.reduce<string | null>((l, o) => (!l || o.created_at > l ? o.created_at : l), null);
    return {
      ...c,
      orderCount: countOrders(placed),
      totalSpent: revenue(placed.filter(isSold)),
      lastOrder: last ? new Date(last).toLocaleDateString('en-GB') : null,
    };
  });

  const totalRevenue = revenue(sold);
  const soldOrders = countOrders(sold);
  const pending = orders.filter((o) => o.status === 'Pending');

  return {
    value,
    totalRevenue,
    todayRevenue: revenue(sold.filter((o) => new Date(o.created_at).toDateString() === now.toDateString())),
    allOrders: countOrders(orders),
    activeOrders: countOrders(orders.filter((o) => o.status !== 'Cancelled')),
    soldOrders,
    pendingOrders: countOrders(pending),
    pendingValue: revenue(pending),
    avgOrderValue: soldOrders ? Math.round(totalRevenue / soldOrders) : 0,
    unitsSold: pieces(sold),
    stockRemaining: products.reduce((s, p) => s + stockOf(p), 0),
    stockCapacity: products.reduce((s, p) => s + capacityOf(p), 0),
    stockValue: products.reduce((s, p) => s + stockOf(p) * (Number(p.price) || 0), 0),
    byProduct: Object.entries(byProduct).sort((a, b) => b[1].rev - a[1].rev),
    topProducts: Object.entries(byProduct)
      .map(([name, d]) => [name, d.count] as [string, number])
      .sort((a, b) => b[1] - a[1]),
    unitsBySize: Object.entries(bySize).sort((a, b) => b[1] - a[1]),
    salesBySource: Object.entries(bySource)
      .map(([source, d]) => [source, { orders: d.keys.size, revenue: d.revenue }] as const)
      .sort((a, b) => b[1].revenue - a[1].revenue),
    restock,
    daysSinceLaunch,
    customersWithStats,
  };
};

/** Egyptian mobile written so Excel keeps it as text (no lost leading zero). */
const csvPhone = (phone: unknown): string => {
  const d = String(phone ?? '').replace(/\D/g, '');
  return /^01\d{9}$/.test(d) ? `+20 ${d.slice(1, 4)} ${d.slice(4, 7)} ${d.slice(7)}` : String(phone ?? '');
};

export const ordersForExport = (orders: Row[]) => {
  const totals = realTotals(orders);
  const firstId = new Map<string, number>();
  orders.forEach((o) => {
    const key = orderKey(o);
    firstId.set(key, Math.min(firstId.get(key) ?? Infinity, o.id));
  });
  return orders.map((o) => {
    const { qty, size } = parseLine(o);
    return {
      Order: firstId.get(orderKey(o)),
      Line: o.id,
      Date: new Date(o.created_at).toLocaleString('en-GB'),
      Status: o.status,
      Customer: o.customers?.name || '',
      Phone: csvPhone(o.customers?.phone),
      Email: o.customers?.email || '',
      Product: o.products?.name || '',
      Size: size,
      Pieces: qty,
      'Total EGP': totals.get(o.id) || 0,
      Governorate: o.governorate || '',
      Address: o.address || '',
      Source: sourceOf(o),
    };
  });
};

export const customersForExport = (customers: Row[]) =>
  customers.map((c) => ({
    Name: c.name,
    Email: c.email || '',
    Phone: csvPhone(c.phone),
    Governorate: c.governorate || '',
    Orders: c.orderCount,
    'Total spent EGP': c.totalSpent,
    'Last order': c.lastOrder || '',
  }));
