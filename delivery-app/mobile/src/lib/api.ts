import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { demoHandle } from '../demo/engine';

const DEMO = process.env.EXPO_PUBLIC_DEMO === '1';

export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';
const TOKEN_KEY = 'elak_token';

// 'merchant' is the v2 (SPEC_MULTISTORE.md) name for the former 'restaurant' role;
// kept alongside it until the server-side rename lands (no server endpoint uses
// 'merchant' yet) so this stays additive for agents working on the v1 shape in parallel.
export type Role = 'customer' | 'courier' | 'restaurant' | 'merchant' | 'admin';
// store_id is the v2 name for restaurant_id (the single store/restaurant a merchant manages).
export type User = { id: number; email: string; name: string; phone: string | null; role: Role; restaurant_id: number | null; store_id?: number | null };
// v1 names kept for any screen still reading them during the parallel server
// rename (see Role/User above); the customer app (JWA-47) below is fully on
// the SPEC_MULTISTORE.md v2 shape: restaurants -> stores, menu_items -> products.
export type Restaurant = { id: number; name: string; cuisine: string; description: string | null; address: string; lat: number; lng: number; min_order_cents: number; prep_minutes: number; is_open: number; distance_km?: number; eta_minutes?: number; deliverable?: boolean };
export type MenuItem = { id: number; restaurant_id: number; category: string; name: string; description: string | null; price_cents: number; available: number };

export type Category = {
  slug: string; name_ar: string; name_en: string; icon: string;
  age_restricted: 0 | 1; cod_limit_cents: number | null;
  requires_delivery_code: 0 | 1; allows_substitution: 0 | 1; default_prep_minutes: number;
};
// Store.category is the store_categories slug FK; Product.category is a free-text
// in-store grouping label (old menu_items.category, e.g. "Mains"/"Dairy"/"Aisle 3").
export type Store = {
  id: number; name: string; category: string; mall_id: number | null;
  description: string | null; city_id: string; address: string; lat: number; lng: number; phone: string | null;
  min_order_cents: number; prep_minutes: number; is_open: number; opening_hours: Record<string, [string, string]> | null;
  distance_km?: number; eta_minutes?: number;
  // Wave 3 (JWA-72/JWA-73): honest road-report-driven delay, present only when
  // lat/lng were sent (GET /stores) and a matching active road_report exists.
  // Raw server slug (e.g. "checkpoint_delay"), never a fabricated/estimated value.
  eta_reason?: string | null;
  deliverable?: boolean;
  // Admin-settable only (no merchant-facing endpoint sets these) — render exactly
  // as returned by the API, never inferred/assumed client-side. Optional because
  // the server may not send them yet for every store.
  verified?: 0 | 1; price_match_pledge?: 0 | 1;
  // Wave 3 (JWA-72/JWA-74): merchant-funded stamp card. stamp_goal null/undefined
  // means the store has no stamp card; stamp_reward_cents caps the
  // loyalty_discount_cents the free/discounted order can credit.
  stamp_goal?: number | null; stamp_reward_cents?: number | null;
};
export type ProductOptionChoice = { id: number; label: string; price_delta_cents: number };
export type ProductOptionGroup = { id: number; name: string; min_choices: number; max_choices: number; choices: ProductOptionChoice[] };
export type ProductUnit = 'piece' | 'kg' | 'g' | 'l' | 'ml';
export type Product = {
  id: number; store_id: number; category: string; sku: string | null; name: string; brand: string | null;
  description: string | null; price_cents: number; unit: ProductUnit; stock_qty: number | null;
  image_emoji: string | null; requires_prescription: 0 | 1; age_restricted: 0 | 1; available: number;
  options?: ProductOptionGroup[];
};
// API.md: GET /stores/:id embeds the store's category metadata directly as
// `category_info`, so screens don't need a second /categories round trip (or
// risk a race where the categories list hasn't loaded yet) just to know
// things like allows_substitution/cod_limit_cents/requires_delivery_code.
export type StoreDetail = { store: Store & { category_info: Category }; products: Product[]; children?: Store[] };
export type SearchResult = { stores: Store[]; products: (Product & { store_name: string })[] };
export type OrderItemOption = { choice_id: number; label: string; price_delta_cents: number };
// server/src/app.js orderView returns the chosen-options snapshot under the key
// `options_snapshot` (each entry also carries option_id/option_name, unused here) —
// API.md documents this field as `options`, which the live server does not match.
// substitution_state/substitute_* (Wave 2, JWA-67): order_items.id is now selected too
// (needed to target a specific line in the propose/respond endpoints below).
export type SubstitutionState = 'none' | 'proposed' | 'accepted' | 'rejected';
export type OrderItem = {
  id: number; product_id: number; name: string; unit_price_cents: number; quantity: number; unit: ProductUnit; options_snapshot?: OrderItemOption[];
  substitution_state: SubstitutionState; substitute_product_id: number | null; substitute_name: string | null; substitute_price_delta_cents: number | null;
};
export type Order = {
  id: number; status: string; payment_method: string; payment_status: string;
  subtotal_cents: number; delivery_fee_cents: number; total_cents: number;
  dest_line: string; dest_lat: number; dest_lng: number; dest_landmark: string | null; created_at: string;
  items: OrderItem[]; events: { status: string; created_at: string }[];
  // category is the store_categories slug (server/src/app.js orderView selects it on `store`);
  // use it with getCategories() to check requires_delivery_code before showing delivery-code UI
  // — the order object itself has no requires_delivery_code field.
  store: { id: number; name: string; address: string; lat: number; lng: number; category: string };
  courier: { name: string; phone: string | null; location: { lat: number; lng: number; updated_at: string } | null } | null;
  delivery_code: string | null; allow_substitution: 0 | 1; substitution_notes: string | null;
  // Wave 3 (JWA-72/JWA-73): always present (0 when no stamp-card reward was redeemed
  // on this order) — see API.md "Order.loyalty_discount_cents ... always present".
  loyalty_discount_cents: number;
};
// GET /me/stamps (Wave 3, JWA-72/JWA-73): per-store stamp-card progress for the
// logged-in customer. Only stores with a stamp_goal configured ever appear here.
export type StampProgress = { store_id: number; store_name: string; count: number; stamp_goal: number; stamp_reward_cents: number };
// GET /courier/cash (Wave 2, JWA-68): a courier's own unremitted cash-on-delivery
// balance, scoped server-side to their own delivered orders.
export type CourierCashEntry = { id: number; order_id: number; amount_cents: number; collected_at: string };
export type CourierCash = { outstanding_cents: number; entries: CourierCashEntry[] };

let categoriesCache: Category[] | null = null;
let categoriesPromise: Promise<Category[]> | null = null;
export async function getCategories(): Promise<Category[]> {
  if (categoriesCache) return categoriesCache;
  if (!categoriesPromise) categoriesPromise = api<{ categories: Category[] }>('GET', '/categories').then((d) => (categoriesCache = d.categories));
  return categoriesPromise;
}

let memoryToken: string | null = null;
// SecureStore has no web implementation, so web (dev/preview only) falls back to localStorage.
const store = {
  get: async (k: string) => { try { return Platform.OS === 'web' ? globalThis.localStorage?.getItem(k) ?? null : await SecureStore.getItemAsync(k); } catch { return null; } },
  set: async (k: string, v: string) => { try { if (Platform.OS === 'web') globalThis.localStorage?.setItem(k, v); else await SecureStore.setItemAsync(k, v); } catch { /* storage unavailable (sandboxed frame) */ } },
  del: async (k: string) => { try { if (Platform.OS === 'web') globalThis.localStorage?.removeItem(k); else await SecureStore.deleteItemAsync(k); } catch { /* ignore */ } },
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
  if (DEMO) {
    await new Promise((r) => setTimeout(r, 120)); // feel like a network call
    const r = demoHandle(method, path, body, memoryToken);
    if (r.status >= 400) throw new ApiError(r.status, r.json?.error ?? 'request_failed', r.json);
    return r.json as T;
  }
  let res: Response;
  try {
    res = await fetch(API_URL + path, {
      method,
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(memoryToken ? { Authorization: `Bearer ${memoryToken}` } : {}) },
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

// Server timestamps come from SQLite's datetime('now'), e.g. "2026-12-24 10:00:00" —
// UTC but with no 'T'/'Z', which some JS engines parse as local time instead of UTC.
// Treat anything without an explicit offset as UTC, matching what the server wrote.
const parseServerDate = (iso: string) => new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso.replace(' ', 'T')}Z`);
export const isStale = (iso: string, maxAgeMs = 2 * 60 * 1000) => Date.now() - parseServerDate(iso).getTime() > maxAgeMs;
