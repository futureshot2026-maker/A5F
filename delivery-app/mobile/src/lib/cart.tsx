import React, { createContext, useContext, useState } from 'react';
import { MenuItem } from './api';

type Line = { item: MenuItem; quantity: number };
type Ctx = { restaurantId: number | null; restaurantName: string; lines: Line[]; add: (i: MenuItem, restaurantName: string) => void; dec: (id: number) => void; clear: () => void; subtotal: number; count: number };
const CartCtx = createContext<Ctx>(null as unknown as Ctx);
export const useCart = () => useContext(CartCtx);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [restaurantId, setRid] = useState<number | null>(null);
  const [restaurantName, setName] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const add = (item: MenuItem, rname: string) => {
    // a cart only holds items from one restaurant: switching starts a new cart
    if (restaurantId !== null && restaurantId !== item.restaurant_id) { setLines([{ item, quantity: 1 }]); setRid(item.restaurant_id); setName(rname); return; }
    setRid(item.restaurant_id); setName(rname);
    setLines((ls) => (ls.some((l) => l.item.id === item.id) ? ls.map((l) => (l.item.id === item.id ? { ...l, quantity: Math.min(20, l.quantity + 1) } : l)) : [...ls, { item, quantity: 1 }]));
  };
  const dec = (id: number) => setLines((ls) => ls.flatMap((l) => (l.item.id !== id ? [l] : l.quantity > 1 ? [{ ...l, quantity: l.quantity - 1 }] : [])));
  const clear = () => { setLines([]); setRid(null); };
  const subtotal = lines.reduce((s, l) => s + l.item.price_cents * l.quantity, 0);
  const count = lines.reduce((s, l) => s + l.quantity, 0);
  return <CartCtx.Provider value={{ restaurantId: lines.length ? restaurantId : null, restaurantName, lines, add, dec, clear, subtotal, count }}>{children}</CartCtx.Provider>;
}
