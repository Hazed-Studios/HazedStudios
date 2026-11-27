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

export const isPoloItem = (item: CartItem): boolean => {
  const name = (item.name || '').toLowerCase();
  return name.includes('linen') || name.includes('polo');
};

/**
 * Price of N polo/linen pieces under the bundle rules:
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

export const getBundleInfo = (cart: CartItem[]): BundleInfo => {
  let totalPoloQty = 0;
  let nonPoloSubtotal = 0;

  for (const item of cart) {
    const qty = item.quantity || 1;
    if (isPoloItem(item)) {
      totalPoloQty += qty;
    } else {
      nonPoloSubtotal += item.price * qty;
    }
  }

  // Pricing rules:
  // Single piece: 700 EGP (was 1,200 EGP -> save 500 EGP)
  // Buy 2 for 1,200 EGP (instead of 1,400 EGP -> save 1,200 EGP vs 2,400 EGP)
  // Buy 3 for 1,650 EGP (instead of 2,100 EGP -> save 1,950 EGP vs 3,600 EGP)
  const regularSaleTotal = totalPoloQty * 700;
  const originalFullTotal = totalPoloQty * 1200;

  const bundleTotal = getPoloBundlePrice(totalPoloQty);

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
    regularSaleTotal: regularSaleTotal + nonPoloSubtotal,
    bundleTotal: bundleTotal + nonPoloSubtotal,
    bundleDiscount,
    originalFullTotal: originalFullTotal + nonPoloSubtotal,
    totalSavedVsOriginal,
    label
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
  const totalPoloQty = cart.reduce((n, i) => n + (isPoloItem(i) ? i.quantity || 1 : 0), 0);
  const poloBundleTotal = getPoloBundlePrice(totalPoloQty);
  const poloUnit = totalPoloQty > 0 ? poloBundleTotal / totalPoloQty : 0;
  const factor = 1 - Math.min(Math.max(discountRate, 0), 1);

  return cart.map((item) => {
    const qty = item.quantity || 1;
    const base = isPoloItem(item) ? poloUnit : item.price;
    return { item, qty, unitPrice: Math.round(base * factor * 100) / 100 };
  });
};
