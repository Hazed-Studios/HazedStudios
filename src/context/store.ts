import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { CartItem } from '../types';

interface CartState {
  cart: CartItem[];

  addToCart: (item: CartItem) => void;
  addMultipleToCart: (items: CartItem[]) => void;
  removeFromCart: (index: number) => void;
  updateQuantity: (index: number, qty: number) => void;
  clearCart: () => void;
  syncPrices: (products: { dbId: number; price: number; oldPrice?: number }[]) => void;

}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      cart: [],

      addToCart: (item) =>
        set((state) => {
          const existingIndex = state.cart.findIndex(
            (i) => i.id === item.id && i.size === item.size && i.color === item.color
          );
          if (existingIndex >= 0) {
            const newCart = [...state.cart];
            const existing = newCart[existingIndex];
            newCart[existingIndex] = {
              ...existing,
              quantity: (existing.quantity || 1) + (item.quantity || 1),
            };
            return { cart: newCart };
          }
          return { cart: [...state.cart, { ...item, quantity: item.quantity || 1 }] };
        }),
      addMultipleToCart: (items) =>
        set((state) => {
          const newCart = [...state.cart];
          for (const item of items) {
            const existingIndex = newCart.findIndex(
              (i) => i.id === item.id && i.size === item.size && i.color === item.color
            );
            if (existingIndex >= 0) {
              const existing = newCart[existingIndex];
              newCart[existingIndex] = {
                ...existing,
                quantity: (existing.quantity || 1) + (item.quantity || 1),
              };
            } else {
              newCart.push({ ...item, quantity: item.quantity || 1 });
            }
          }
          return { cart: newCart };
        }),
      removeFromCart: (index) =>
        set((state) => ({
          cart: state.cart.filter((_, i) => i !== index),
        })),
      updateQuantity: (index, qty) =>
        set((state) => {
          const newCart = [...state.cart];
          if (!newCart[index]) return { cart: newCart };
          if (qty <= 0) {
            newCart.splice(index, 1);
          } else {
            newCart[index] = { ...newCart[index], quantity: qty };
          }
          return { cart: newCart };
        }),
      clearCart: () => set({ cart: [] }),
      // A cart kept in the browser holds the price from when it was filled.
      // Update it to the current price so the cart, the checkout and the
      // order the database saves all agree.
      syncPrices: (products) =>
        set((state) => {
          let changed = false;
          const cart = state.cart.map((item) => {
            const p = products.find((x) => x.dbId === item.id);
            if (!p || p.price <= 0 || (p.price === item.price && p.oldPrice === item.oldPrice)) return item;
            changed = true;
            return { ...item, price: p.price, oldPrice: p.oldPrice };
          });
          return changed ? { cart } : state;
        }),

    }),
    {
      name: 'hazed-storage',
    }
  )
);

interface AdminState {
  isAdmin: boolean;
  login: () => void;
  logout: () => void;
}

export const useAdminStore = create<AdminState>()(
  persist(
    (set) => ({
      isAdmin: false,
      login: () => set({ isAdmin: true }),
      logout: () => set({ isAdmin: false }),
    }),
    {
      name: 'hz_adm',
    }
  )
);

interface NotificationState {
  message: string | null;
  color: string;
  showNotif: (msg: string, color?: string) => void;
  hideNotif: () => void;
}

// Keep a single hide-timer so a new notification isn't cut short by the
// timer of the previous one.
let notifTimer: ReturnType<typeof setTimeout> | null = null;

export const useNotificationStore = create<NotificationState>((set) => ({
  message: null,
  color: 'var(--cr)',
  showNotif: (msg, color = 'var(--cr)') => {
    if (notifTimer) clearTimeout(notifTimer);
    set({ message: msg, color });
    notifTimer = setTimeout(() => {
      set({ message: null });
      notifTimer = null;
    }, 2800);
  },
  hideNotif: () => {
    if (notifTimer) clearTimeout(notifTimer);
    notifTimer = null;
    set({ message: null });
  },
}));

interface AppState {
  isLoaded: boolean;
  setLoaded: (loaded: boolean) => void;
}

export const useAppStore = create<AppState>()((set) => ({
  isLoaded: false,
  setLoaded: (loaded) => set({ isLoaded: loaded }),
}));
