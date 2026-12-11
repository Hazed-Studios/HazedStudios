import { useState, useEffect } from 'react';
import type { Product } from '../types';
import { supabase } from '../lib/supabase';
import { useAppStore } from '../context/store';

const FALLBACK_PRODUCTS: Product[] = [
  {
    id: 1,
    dbId: 1,
    name: 'Polo Linen Shirt',
    cat: 'Tops',
    price: 700,
    oldPrice: 1200,
    stock: 50,
    sizeStock: { S: 15, M: 20, L: 15 },
    story:
      'Our highly anticipated drop. Crafted from premium linen, this polo redefines summer elegance with a relaxed yet tailored fit.',
    details: ['Premium linen blend', 'Relaxed tailored fit', 'Breathable'],
    serial: 'DROP-01-POLO',
    visual: `${import.meta.env.BASE_URL}images/baby blue.webp`,
    gallery: [
      `${import.meta.env.BASE_URL}images/opt/1B-v2.webp`,
      `${import.meta.env.BASE_URL}images/opt/2B-v2.webp`,
      `${import.meta.env.BASE_URL}images/opt/3B-v2.webp`,
      `${import.meta.env.BASE_URL}images/opt/4B-v2.webp`,
    ],
  },
];

const resolveImagePath = (path: string | null | undefined): string => {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;
};

// Products are fetched once per page load and shared by every component
// that uses this hook (shop, product page, search...), instead of a new
// Supabase request each time one of them mounts.
let cachedResult: { products: Product[]; error: string | null } | null = null;
let inflight: Promise<{ products: Product[]; error: string | null }> | null = null;

export const useProducts = () => {
  const [products, setProducts] = useState<Product[]>(cachedResult?.products ?? []);
  const [loading, setLoading] = useState(!cachedResult);
  const [error, setError] = useState<string | null>(cachedResult?.error ?? null);

  useEffect(() => {
    if (cachedResult) return;
    let cancelled = false;

    if (!inflight) {
      inflight = fetchProducts().then((result) => {
        // Only keep successful loads, so a network hiccup is retried on the next page.
        if (!result.error) cachedResult = result;
        inflight = null;
        return result;
      });
    }

    const pending = inflight;
    pending.then((result) => {
      if (cancelled) return;
      setProducts(result.products);
      setError(result.error);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Update global app state when products finish loading
  useEffect(() => {
    if (!loading) {
      useAppStore.getState().setLoaded(true);
    }
  }, [loading]);

  return { products, loading, error };
};

/** Call after an order so the next page shows the updated stock. */
export const invalidateProductsCache = () => {
  cachedResult = null;
  inflight = null;
};

async function fetchProducts(): Promise<{ products: Product[]; error: string | null }> {
  try {
    const { data: rows, error: dbError } = await supabase
      .from('products')
      .select('*, product_stock(size, quantity)')
      .order('created_at', { ascending: true });

    if (dbError) throw dbError;

    if (!rows || rows.length === 0) {
      // No products in the database yet — show the placeholder drop
      // instead of an empty shop page.
      return { products: FALLBACK_PRODUCTS, error: null };
    }

    const mapped: Product[] = rows.map((row: any) => {
      const sizeStock: Record<string, number> = {};
      (row.product_stock || []).forEach((s: { size: string; quantity: number }) => {
        sizeStock[s.size] = s.quantity;
      });
      const totalStock = Object.keys(sizeStock).length
        ? Object.values(sizeStock).reduce((sum, q) => sum + q, 0)
        : row.stock ?? 0;

      let visual = row.visual || row.image_url;
      let gallery = row.gallery || [];

      if (row.name.includes('Natural Linen')) {
        // Front, Side, Back, Styled front — web-optimised WebP (1600px tall).
        // Bump the -vN suffix whenever these photos change: /images is browser-cached for a day.
        gallery = ['images/opt/1N-v2.webp', 'images/opt/2N-v2.webp', 'images/opt/3N-v2.webp', 'images/opt/4N-v2.webp'];
        visual = 'images/natural linen.webp';
      } else if (row.name.includes('Baby Blue')) {
        // Front, Side, Back, Styled front
        gallery = ['images/opt/1B-v2.webp', 'images/opt/2B-v2.webp', 'images/opt/3B-v2.webp', 'images/opt/4B-v2.webp'];
        visual = 'images/baby blue.webp';
      }

      return {
        id: row.id,
        dbId: row.id,
        name: row.name,
        cat: row.cat || row.collection || '',
        price: Number(row.price) || 0,
        oldPrice: Number(row.old_price) > Number(row.price) ? Number(row.old_price) : undefined,
        stock: totalStock,
        sizeStock,
        story: row.story || row.description || '',
        details: row.details || [],
        serial: row.serial || row.sku || '',
        visual: resolveImagePath(visual),
        gallery: gallery.map(resolveImagePath),
      };
    });

    return { products: mapped, error: null };
  } catch (e) {
    console.error('Failed to load products from Supabase, using fallback:', e);
    return {
      products: FALLBACK_PRODUCTS,
      error: e instanceof Error ? e.message : 'Failed to load products',
    };
  }
}
