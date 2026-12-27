import React, { createContext, useContext, useState } from 'react';
import { Category, OrderItemOption, Product } from './api';

export type Line = { key: string; product: Product; quantity: number; options: OrderItemOption[] };

const lineKey = (productId: number, options: OrderItemOption[]) => `${productId}:${options.map((o) => o.choice_id).sort((a, b) => a - b).join(',')}`;
const unitPriceCents = (product: Product, options: OrderItemOption[]) => product.price_cents + options.reduce((s, o) => s + o.price_delta_cents, 0);
export const lineTotalCents = (l: Line) => Math.round(unitPriceCents(l.product, l.options) * l.quantity);

type Ctx = {
  storeId: number | null; storeName: string; category: Category | null;
  lines: Line[];
  // A cart only ever holds items from one store. If the cart is empty, or already
  // belongs to this store, the item is added directly; otherwise the caller must
  // confirm clearing the current cart first (see wouldSwitchStore/switchStoreAndAdd).
  wouldSwitchStore: (storeId: number) => boolean;
  addToCurrentStore: (product: Product, storeId: number, storeName: string, category: Category | null, options: OrderItemOption[], quantity: number) => void;
  switchStoreAndAdd: (product: Product, storeId: number, storeName: string, category: Category | null, options: OrderItemOption[], quantity: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeLine: (key: string) => void;
  clear: () => void;
  allowSubstitution: boolean; setAllowSubstitution: (v: boolean) => void;
  substitutionNotes: string; setSubstitutionNotes: (v: string) => void;
  subtotal: number; count: number; hasAgeRestricted: boolean;
};
const CartCtx = createContext<Ctx | null>(null);
export const useCart = () => {
  const c = useContext(CartCtx);
  if (!c) throw new Error('useCart() must be used inside <CartProvider>');
  return c;
};

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [storeId, setStoreId] = useState<number | null>(null);
  const [storeName, setStoreName] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [allowSubstitution, setAllowSubstitution] = useState(false);
  const [substitutionNotes, setSubstitutionNotes] = useState('');

  const upsert = (product: Product, options: OrderItemOption[], quantity: number) => {
    const key = lineKey(product.id, options);
    setLines((ls) => (ls.some((l) => l.key === key) ? ls.map((l) => (l.key === key ? { ...l, quantity: l.quantity + quantity } : l)) : [...ls, { key, product, quantity, options }]));
  };
  const wouldSwitchStore = (id: number) => lines.length > 0 && storeId !== null && storeId !== id;
  const addToCurrentStore = (product: Product, id: number, name: string, cat: Category | null, options: OrderItemOption[], quantity: number) => {
    setStoreId(id); setStoreName(name); setCategory(cat);
    upsert(product, options, quantity);
  };
  const switchStoreAndAdd = (product: Product, id: number, name: string, cat: Category | null, options: OrderItemOption[], quantity: number) => {
    setLines([{ key: lineKey(product.id, options), product, quantity, options }]);
    setStoreId(id); setStoreName(name); setCategory(cat);
    setAllowSubstitution(false); setSubstitutionNotes('');
  };
  const setQuantity = (key: string, quantity: number) => setLines((ls) => (quantity <= 0 ? ls.filter((l) => l.key !== key) : ls.map((l) => (l.key === key ? { ...l, quantity } : l))));
  const removeLine = (key: string) => setLines((ls) => ls.filter((l) => l.key !== key));
  const clear = () => { setLines([]); setStoreId(null); setStoreName(''); setCategory(null); setAllowSubstitution(false); setSubstitutionNotes(''); };

  const subtotal = lines.reduce((s, l) => s + lineTotalCents(l), 0);
  const count = lines.reduce((s, l) => s + (l.product.unit === 'piece' ? l.quantity : 1), 0);
  const hasAgeRestricted = lines.some((l) => l.product.age_restricted === 1);

  return (
    <CartCtx.Provider value={{
      storeId: lines.length ? storeId : null, storeName, category, lines,
      wouldSwitchStore, addToCurrentStore, switchStoreAndAdd, setQuantity, removeLine, clear,
      allowSubstitution, setAllowSubstitution, substitutionNotes, setSubstitutionNotes,
      subtotal, count, hasAgeRestricted,
    }}>
      {children}
    </CartCtx.Provider>
  );
}
