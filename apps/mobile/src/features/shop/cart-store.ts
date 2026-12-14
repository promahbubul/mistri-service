import type { Product } from '@/contracts';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist, type PersistStorage, type StorageValue } from 'zustand/middleware';

import { addItem, readCart, setQuantity, type CartItem } from './cart';

interface SavedCart {
  items: CartItem[];
}

interface CartState extends SavedCart {
  /** False when the cart has no room for another product. */
  add: (product: Pick<Product, 'id' | 'nameBn'>, quantity: number) => boolean;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
}

/**
 * Never throws: a cart that cannot be read counts as no cart (otherwise the store would wait for
 * it forever), and one that cannot be saved still works until the app closes.
 */
const storage: PersistStorage<SavedCart> = {
  getItem: async (name) => {
    try {
      const saved = await AsyncStorage.getItem(name);
      return saved ? (JSON.parse(saved) as StorageValue<SavedCart>) : null;
    } catch {
      return null;
    }
  },
  setItem: (name, value) =>
    AsyncStorage.setItem(name, JSON.stringify(value)).catch(() => undefined),
  removeItem: (name) => AsyncStorage.removeItem(name).catch(() => undefined),
};

/** The cart lives on this phone, not on the server (decision 0006 §5). */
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
      name: 'mistri.cart',
      version: 1,
      storage,
      partialize: ({ items }) => ({ items }),
      merge: (saved, current) => ({ ...current, items: readCart(saved) }),
    },
  ),
);

/** False for the moment it takes to read the saved cart after the app starts. */
export const useCartReady = () =>
  useSyncExternalStore(useCart.persist.onFinishHydration, useCart.persist.hasHydrated, () => false);
