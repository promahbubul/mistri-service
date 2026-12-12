'use client';

import type { Product } from '@mistri/shared';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { addItem, readCart, setQuantity, type CartItem } from './cart';

const STORAGE_KEY = 'mistri-cart';

interface CartState {
  items: CartItem[];
  /** False when the cart has no room for another product. */
  add: (product: Pick<Product, 'id' | 'nameBn'>, quantity: number) => boolean;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

/** The cart lives in this browser (localStorage), not on the server (decision 0006 §5). */
export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      add: (product, quantity) => {
        const items = addItem(get().items, product, quantity);
        if (items) set({ items });
        return items !== null;
      },
      setQuantity: (productId, quantity) =>
        set(({ items }) => ({ items: setQuantity(items, productId, quantity) })),
      remove: (productId) =>
        set(({ items }) => ({ items: items.filter((item) => item.productId !== productId) })),
      clear: () => set({ items: [] }),
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: ({ items }) => ({ items }),
      merge: (saved, current) => ({ ...current, items: readCart(saved) }),
    },
  ),
);

// Two open tabs show the same cart.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY) void useCart.persist.rehydrate();
  });
}

const never = () => () => undefined;

/** False on the server and in the first render, when the stored cart is not known yet. */
export const useCartReady = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
