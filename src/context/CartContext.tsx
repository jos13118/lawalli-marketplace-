import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from './AuthContext';
import type { Product } from '../types';

export interface CartLine {
  product_id: string;
  quantity: number;
  product?: Product;
}

interface CartValue {
  lines: CartLine[];
  count: number;
  subtotalUsd: number;
  loading: boolean;
  add: (product: Product, quantity?: number) => Promise<void>;
  setQuantity: (productId: string, quantity: number) => Promise<void>;
  remove: (productId: string) => Promise<void>;
  clear: () => Promise<void>;
  reload: () => Promise<void>;
}

const CartContext = createContext<CartValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    if (!user) {
      setLines([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      setLines(await api.cart.items());
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (authLoading) return;
    void reload();
  }, [authLoading, reload]);

  const add = useCallback(
    async (product: Product, quantity = 1) => {
      if (!user) throw new Error('login_required');
      await api.cart.add(product.id, quantity);
      await reload();
    },
    [user, reload],
  );

  const setQuantity = useCallback(
    async (productId: string, quantity: number) => {
      await api.cart.setQuantity(productId, quantity);
      await reload();
    },
    [reload],
  );

  const remove = useCallback(
    async (productId: string) => {
      await api.cart.setQuantity(productId, 0);
      await reload();
    },
    [reload],
  );

  const clear = useCallback(async () => {
    await api.cart.clear();
    await reload();
  }, [reload]);

  const value = useMemo<CartValue>(() => {
    const count = lines.reduce((sum, line) => sum + line.quantity, 0);
    const subtotalUsd = lines.reduce(
      (sum, line) => sum + (line.product?.price_usd ?? 0) * line.quantity,
      0,
    );
    return { lines, count, subtotalUsd, loading, add, setQuantity, remove, clear, reload };
  }, [lines, loading, add, setQuantity, remove, clear, reload]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>');
  return ctx;
}
