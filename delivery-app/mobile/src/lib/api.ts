import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const TOKEN_KEY = 'wasal_token';

export type Role = 'customer' | 'courier' | 'restaurant' | 'admin';
export type User = { id: number; email: string; name: string; phone: string | null; role: Role; restaurant_id: number | null };
export type Restaurant = { id: number; name: string; cuisine: string; description: string | null; address: string; lat: number; lng: number; min_order_cents: number; prep_minutes: number; is_open: number; distance_km?: number; eta_minutes?: number; deliverable?: boolean };
export type MenuItem = { id: number; restaurant_id: number; category: string; name: string; description: string | null; price_cents: number; available: number };
export type OrderItem = { menu_item_id: number; name: string; unit_price_cents: number; quantity: number };
export type Order = {
  id: number; status: string; payment_method: string; payment_status: string;
  subtotal_cents: number; delivery_fee_cents: number; total_cents: number;
  dest_line: string; dest_lat: number; dest_lng: number; created_at: string;
  items: OrderItem[]; events: { status: string; created_at: string }[];
  restaurant: { id: number; name: string; address: string; lat: number; lng: number };
  courier: { name: string; phone: string | null; location: { lat: number; lng: number; updated_at: string } | null } | null;
};

let memoryToken: string | null = null;
// SecureStore has no web implementation, so web (dev/preview only) falls back to localStorage.
const store = {
  get: async (k: string) => (Platform.OS === 'web' ? globalThis.localStorage?.getItem(k) ?? null : SecureStore.getItemAsync(k)),
  set: async (k: string, v: string) => { if (Platform.OS === 'web') globalThis.localStorage?.setItem(k, v); else await SecureStore.setItemAsync(k, v); },
  del: async (k: string) => { if (Platform.OS === 'web') globalThis.localStorage?.removeItem(k); else await SecureStore.deleteItemAsync(k); },
};
export async function loadToken() { memoryToken = await store.get(TOKEN_KEY); return memoryToken; }
export async function saveToken(t: string | null) {
  memoryToken = t;
  if (t) await store.set(TOKEN_KEY, t); else await store.del(TOKEN_KEY);
}

export class ApiError extends Error {
  constructor(public status: number, public code: string, public body?: unknown) { super(code); }
}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'network_error');
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'request_failed', data);
  return data as T;
}

export const money = (cents: number) => `${(cents / 100).toFixed(2)} ₪`;
