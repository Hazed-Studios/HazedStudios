import type { CartItem } from '../types';

export interface BundleInfo {
  qualifies: boolean;
  totalPoloQty: number;
  regularSaleTotal: number;
  bundleTotal: number;
  bundleDiscount: number; // e.g. 200 for 2, 450 for 3
  originalFullTotal: number; // e.g. 2400 for 2, 3600 for 3
  totalSavedVsOriginal: number; // e.g. 1200 for 2, 1950 for 3
  label: string;
}

export const isPoloItem = (item: { name?: string }): boolean => {
  const name = (item.name || '').toLowerCase();
  return name.includes('linen') || name.includes('polo');
};

/**
 * The Bundle & Save offer only exists while the shirt sells at this price.
 * Change the price in the database (products.price) to switch the whole site:
 * at 700 every bundle box shows and applies, at any other price none do.
 * The checkout database function and api/_lib/pricing.js use the same rule.
 */
export const BUNDLE_PIECE_PRICE = 700;

export const isBundleItem = (item: { name?: string; price?: number }): boolean =>
  isPoloItem(item) && Number(item.price) === BUNDLE_PIECE_PRICE;

/** True while the shop's shirts are priced for the bundle offer. */
export const bundlesActive = (products: { name?: string; price?: number }[]): boolean =>
  products.some(isBundleItem);

/**
 * Price of N pieces under the bundle rules:
 * 1 = 700, 2 = 1,200, 3 = 1,650, then groups of 3 + the best remainder.
 */
export const getPoloBundlePrice = (qty: number): number => {
  if (qty <= 0) return 0;
  const groupsOf3 = Math.floor(qty / 3);
  const rem = qty % 3;
  let total = groupsOf3 * 1650;
  if (rem === 2) total += 1200;
  else if (rem === 1) total += 700;
  return total;
};

/** What `qty` pieces at `price` each cost, with the bundle when it applies. */
export const piecesTotal = (price: number, qty: number): number =>
  price === BUNDLE_PIECE_PRICE ? getPoloBundlePrice(qty) : price * qty;

export const getBundleInfo = (cart: CartItem[]): BundleInfo => {
  let totalPoloQty = 0; // pieces the bundle applies to
  let otherSubtotal = 0;
  let regularSaleTotal = 0;
  let originalFullTotal = 0;

  for (const item of cart) {
    const qty = item.quantity || 1;
    regularSaleTotal += item.price * qty;
    originalFullTotal += (item.oldPrice || item.price) * qty;
    if (isBundleItem(item)) totalPoloQty += qty;
    else otherSubtotal += item.price * qty;
  }

  const bundleTotal = getPoloBundlePrice(totalPoloQty) + otherSubtotal;
  const bundleDiscount = Math.max(0, regularSaleTotal - bundleTotal);
  const totalSavedVsOriginal = Math.max(0, originalFullTotal - bundleTotal);

  let label = '';
  if (totalPoloQty === 2) {
    label = 'Buy 2 for 1,200 EGP (Save 1,200 EGP instead of 1,400)';
  } else if (totalPoloQty === 3) {
    label = 'Buy 3 for 1,650 EGP (Save 1,950 EGP instead of 2,100)';
  } else if (totalPoloQty > 3) {
    label = `Bundle & Save (${totalPoloQty} Pieces — Saved ${totalSavedVsOriginal.toLocaleString()} EGP)`;
  }

  return {
    qualifies: totalPoloQty >= 2,
    totalPoloQty,
    regularSaleTotal,
    bundleTotal,
    bundleDiscount,
    originalFullTotal,
    totalSavedVsOriginal,
    label,
  };
};

export const calculateCartTotal = (cart: CartItem[]): number => {
  return getBundleInfo(cart).bundleTotal;
};

export const calculateCartSubtotal = (cart: CartItem[]): number => {
  return getBundleInfo(cart).regularSaleTotal;
};

export const calculateCartOriginalTotal = (cart: CartItem[]): number => {
  return getBundleInfo(cart).originalFullTotal;
};

export interface PricedLine {
  item: CartItem;
  qty: number;
  /** Final price per piece after bundle + coupon, rounded to 2 decimals. */
  unitPrice: number;
}

/**
 * Splits the final cart total (bundle pricing + optional coupon) across the
 * cart lines, so the prices saved with the order add up to what the
 * customer actually saw at checkout.
 */
export const getPricedLines = (cart: CartItem[], discountRate = 0): PricedLine[] => {
  const totalPoloQty = cart.reduce((n, i) => n + (isBundleItem(i) ? i.quantity || 1 : 0), 0);
  const poloBundleTotal = getPoloBundlePrice(totalPoloQty);
  const poloUnit = totalPoloQty > 0 ? poloBundleTotal / totalPoloQty : 0;
  const factor = 1 - Math.min(Math.max(discountRate, 0), 1);

  return cart.map((item) => {
    const qty = item.quantity || 1;
    const base = isBundleItem(item) ? poloUnit : item.price;
    return { item, qty, unitPrice: Math.round(base * factor * 100) / 100 };
  });
};
