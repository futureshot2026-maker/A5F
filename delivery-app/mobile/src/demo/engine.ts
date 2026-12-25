// In-browser demo backend. Used ONLY when EXPO_PUBLIC_DEMO=1 (the hosted preview), so the app can be
// tried without a server. It mimics the real API's shapes and key rules (stock, COD limit, age and
// prescription rules, delivery code) with an in-memory store; nothing is persisted or sent anywhere.
/* eslint-disable @typescript-eslint/no-explicit-any */
import data from './data.json';

type Any = any;
const D = data as Any;
const PASSWORD = 'demo-password-1';
const users: Any[] = [
  { id: 3, email: 'customer@demo.local', name: 'زبون تجريبي', phone: '+970599654321', role: 'customer', store_id: null },
  { id: 2, email: 'courier@demo.local', name: 'مندوب تجريبي', phone: '+970599123456', role: 'courier', store_id: null },
  { id: 4, email: 'restaurant1@demo.local', name: 'طاقم فلافل الحارة', phone: '+970599333444', role: 'merchant', store_id: 1 },
  { id: 1, email: 'admin@demo.local', name: 'مدير النظام', phone: '+970599111222', role: 'admin', store_id: null },
];
const orders: Any[] = [];
const reports: Any[] = [];
const roadFor = (lat: number, lng: number) => reports.find((r) => r.expires > Date.now() && km(lat, lng, r.lat, r.lng) * 1000 <= r.radius_m);
const courierState: Record<number, Any> = {};
let nextUser = 100, nextOrder = 1, nextProduct = 10000;

class Err extends Error { constructor(public status: number, public code: string, public extra: Any = {}) { super(code); } }
const km = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = (d: number) => (d * Math.PI) / 180, R = 6371, dLat = r(bLat - aLat), dLng = r(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const feeCents = (k: number) => Math.round((500 + Math.round(k * 150)) / 50) * 50;
const eta = (prep: number, k: number) => Math.round(prep + 5 + k * 4);
const cat = (slug: string) => D.categories.categories.find((c: Any) => c.slug === slug) ?? {};
const storeById = (id: number) => D.stores.find((s: Any) => s.id === id);
const detail = (id: number) => D.details[id];
const tokenUser = (t?: string | null) => (t && t.startsWith('demo-') ? users.find((u) => u.id === Number(t.slice(5))) : null);
const need = (u: Any, ...roles: string[]) => { if (!u) throw new Err(401, 'unauthorized'); if (roles.length && !roles.includes(u.role)) throw new Err(403, 'forbidden'); };

const STAGES: [string, number][] = [['accepted', 6], ['preparing', 14], ['ready', 24], ['picked_up', 44], ['delivered', 70]];
function status(o: Any): string {
  if (o.final) return o.final;
  if (o.manual) return o.manual;
  const t = (Date.now() - o.created) / 1000; let s = 'placed';
  for (const [name, at] of STAGES) { if (t >= at) s = name; }
  return s;
}
function view(o: Any, forRole = 'customer'): Any {
  const st = status(o); const s = storeById(o.store_id);
  const autoCourier = !o.final && !o.manual && ['picked_up', 'delivered'].includes(st);
  const cid = o.courier_id ?? (autoCourier ? 2 : null);
  const flow = ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered'];
  const upto = flow.indexOf(st);
  const events = (upto >= 0 ? flow.slice(0, upto + 1) : ['placed', st]).map((x, i) => ({ status: x, created_at: new Date(o.created + i * 1000).toISOString() }));
  let courier = null;
  if (cid && ['ready', 'picked_up', 'delivered'].includes(st)) {
    const p = st === 'picked_up' ? Math.min(1, ((Date.now() - o.created) / 1000 - 44) / 26) : st === 'delivered' ? 1 : 0;
    courier = { name: 'مندوب تجريبي', phone: '+970599123456', location: { lat: s.lat + (o.dest_lat - s.lat) * p, lng: s.lng + (o.dest_lng - s.lng) * p, updated_at: new Date().toISOString() } };
  }
  const customer = forRole === 'customer' ? null : { name: 'زبون تجريبي', phone: '+970599654321' };
  return { ...o.public, status: st, courier_id: cid, payment_status: st === 'delivered' ? 'paid' : o.public.payment_status, events, courier,
    customer, delivery_code: forRole === 'customer' ? o.code : undefined, delivery_code_locked: false, store: { id: s.id, name: s.name, address: s.address, lat: s.lat, lng: s.lng, category: s.category } };
}
const getOrder = (id: number) => { const o = orders.find((x) => x.id === id); if (!o) throw new Err(404, 'not_found'); return o; };
const mine = (u: Any, o: Any) => u.role === 'admin' || (u.role === 'customer' && o.customer_id === u.id) || (u.role === 'merchant' && u.store_id === o.store_id) || (u.role === 'courier' && (o.courier_id === u.id || status(o) !== 'placed'));

export function demoHandle(method: string, fullPath: string, body: Any, token?: string | null): { status: number; json: Any } {
  try { return { status: method === 'POST' && fullPath === '/orders' ? 201 : method === 'POST' && fullPath === '/auth/register' ? 201 : 200, json: route(method, fullPath, body ?? {}, tokenUser(token)) }; }
  catch (e: Any) { if (e instanceof Err) return { status: e.status, json: { error: e.code, ...e.extra } }; console.error(e); return { status: 500, json: { error: 'internal' } }; }
}

function route(method: string, fullPath: string, b: Any, u: Any): Any {
  const [path, qs] = fullPath.split('?'); const q = new URLSearchParams(qs || ''); const m = (re: RegExp) => path.match(re);
  if (method === 'POST' && path === '/auth/login') {
    const x = users.find((v) => v.email === String(b.email).toLowerCase()); if (!x || b.password !== PASSWORD && !x.custom) throw new Err(401, 'invalid_credentials');
    if (x.custom && x.password !== b.password) throw new Err(401, 'invalid_credentials');
    return { token: 'demo-' + x.id, user: x };
  }
  if (method === 'POST' && path === '/auth/register') {
    if (!['customer', 'courier'].includes(b.role || 'customer')) throw new Err(400, 'validation');
    if (users.some((v) => v.email === String(b.email).toLowerCase())) throw new Err(409, 'email_taken');
    const x = { id: nextUser++, email: String(b.email).toLowerCase(), name: b.name, phone: b.phone ?? null, role: b.role || 'customer', store_id: null, custom: true, password: b.password };
    users.push(x); return { token: 'demo-' + x.id, user: x };
  }
  if (method === 'GET' && path === '/road-reports') return { road_reports: reports.filter((r) => r.expires > Date.now()).map(({ expires, ...x }) => x) };
  if (method === 'POST' && path === '/road-reports') {
    need(u, 'courier', 'merchant', 'admin'); const rep = { id: reports.length + 1, reporter_id: u.id, city_id: b.city_id, lat: b.lat, lng: b.lng, radius_m: b.radius_m, kind: b.kind, extra_minutes: b.extra_minutes, ttl_minutes: b.ttl_minutes, expires: Date.now() + b.ttl_minutes * 60000 };
    reports.push(rep); const { expires, ...pub } = rep; return { road_report: pub };
  }
  if (method === 'GET' && path === '/me/stamps') { need(u, 'customer'); return { stamps: [] }; }
  if (method === 'GET' && path === '/me') { need(u); return { user: u }; }
  if (method === 'DELETE' && path === '/me') { need(u); users.splice(users.indexOf(u), 1); return { ok: true }; }
  if (method === 'POST' && path === '/reports') return { ok: true };
  if (method === 'GET' && path === '/categories') return D.categories;
  if (method === 'GET' && path === '/stores') {
    const lat = q.get('lat'), lng = q.get('lng'), c = q.get('category'), mall = q.get('mall_id'), s = (q.get('search') || '').toLowerCase();
    let rows = D.stores.filter((x: Any) => (!c || x.category === c) && (!mall || String(x.mall_id) === mall) && (!s || (x.name + x.category).toLowerCase().includes(s)));
    rows = rows.map((x: Any) => { if (!lat) return x; const k = km(+lat, +lng!, x.lat, x.lng); const rr = roadFor(x.lat, x.lng); return { ...x, distance_km: Math.round(k * 10) / 10, eta_minutes: eta(x.prep_minutes, k) + (rr?.extra_minutes ?? 0), eta_reason: rr?.kind ?? null, deliverable: k <= 8 }; });
    if (lat) rows.sort((a: Any, b2: Any) => a.distance_km - b2.distance_km); return { stores: rows };
  }
  let r = m(/^\/stores\/(\d+)$/);
  if (r && method === 'GET') { const d = detail(+r[1]); if (!d) throw new Err(404, 'not_found'); return d; }
  if (r && method === 'PATCH') { need(u, 'merchant', 'admin'); const s = storeById(+r[1]); if (b.is_open !== undefined) { s.is_open = b.is_open ? 1 : 0; detail(s.id).store.is_open = s.is_open; } if (b.prep_minutes) s.prep_minutes = b.prep_minutes; return { store: s }; }
  r = m(/^\/stores\/(\d+)\/products$/);
  if (r && method === 'POST') { need(u, 'merchant', 'admin'); const p = { id: nextProduct++, store_id: +r[1], category: b.category || 'عام', name: b.name, description: b.description ?? '', price_cents: b.price_cents, sku: null, unit: b.unit || 'piece', stock_qty: b.stock_qty ?? null, image_emoji: null, requires_prescription: 0, age_restricted: 0, brand: null, available: 1, options: [] }; detail(+r[1]).products.push(p); return { product: p }; }
  r = m(/^\/products\/(\d+)$/);
  if (r && method === 'PATCH') { need(u, 'merchant', 'admin'); for (const d of Object.values(D.details) as Any[]) { const p = d.products.find((x: Any) => x.id === +r![1]); if (p) { Object.assign(p, b, b.available !== undefined ? { available: b.available ? 1 : 0 } : {}); return { product: p }; } } throw new Err(404, 'not_found'); }
  if (method === 'GET' && path === '/search') {
    const s = (q.get('q') || '').toLowerCase(); if (!s) return { stores: [], products: [] };
    const products: Any[] = []; for (const d of Object.values(D.details) as Any[]) for (const p of d.products) if ((p.name + (p.brand || '')).toLowerCase().includes(s)) products.push({ id: p.id, store_id: p.store_id, category: p.category, name: p.name, price_cents: p.price_cents, unit: p.unit, image_emoji: p.image_emoji, brand: p.brand, available: p.available, store_name: storeById(p.store_id)?.name });
    return { stores: D.stores.filter((x: Any) => x.name.toLowerCase().includes(s)), products: products.slice(0, 30) };
  }
  if (method === 'POST' && path === '/orders') return placeOrder(b, u);
  if (method === 'GET' && path === '/orders') { need(u); return { orders: orders.filter((o) => mine(u, o) && (u.role !== 'courier' || o.courier_id === u.id)).reverse().map((o) => view(o, u.role)) }; }
  if (method === 'GET' && path === '/merchant/orders') { need(u, 'merchant', 'admin'); return { orders: orders.filter((o) => u.role === 'admin' || o.store_id === u.store_id).reverse().map((o) => view(o, u.role)) }; }
  r = m(/^\/orders\/(\d+)$/);
  if (r && method === 'GET') { need(u); const o = getOrder(+r[1]); if (!mine(u, o)) throw new Err(404, 'not_found'); return { order: view(o, u.role) }; }
  r = m(/^\/orders\/(\d+)\/status$/);
  if (r && method === 'POST') return setStatus(getOrder(+r[1]), b, u);
  if (method === 'POST' && path === '/courier/state') { need(u, 'courier'); courierState[u.id] = { ...courierState[u.id], online: !!b.online, lat: b.lat, lng: b.lng }; return { ok: true }; }
  if (method === 'POST' && path === '/courier/location') { need(u, 'courier'); courierState[u.id] = { ...courierState[u.id], online: true, lat: b.lat, lng: b.lng }; return { ok: true }; }
  if (method === 'GET' && path === '/courier/available') {
    need(u, 'courier'); if (!courierState[u.id]?.online) return { orders: [] };
    return { orders: orders.filter((o) => !o.courier_id && !o.final && ['accepted', 'preparing', 'ready'].includes(status(o))).map((o) => { const s = storeById(o.store_id); return { id: o.id, status: status(o), store: { name: s.name, address: s.address, lat: s.lat, lng: s.lng }, dest_line: o.public.dest_line, delivery_fee_cents: o.public.delivery_fee_cents, to_store_km: 0.5 }; }) };
  }
  r = m(/^\/courier\/orders\/(\d+)\/claim$/);
  if (r && method === 'POST') { need(u, 'courier'); const o = getOrder(+r[1]); if (!courierState[u.id]?.online) throw new Err(409, 'go_online_first'); if (o.courier_id || o.final || !['accepted', 'preparing', 'ready'].includes(status(o))) throw new Err(409, 'already_taken_or_unavailable'); o.manual = status(o); o.courier_id = u.id; return { order: view(o, 'courier') }; }
  throw new Err(404, 'not_found');
}

function placeOrder(b: Any, u: Any) {
  need(u, 'customer');
  const s = storeById(b.store_id); if (!s) throw new Err(404, 'store_not_found'); if (s.category === 'mall') throw new Err(422, 'mall_not_orderable'); if (!s.is_open) throw new Err(409, 'store_closed');
  const k = km(b.address.lat, b.address.lng, s.lat, s.lng); if (k > 8) throw new Err(422, 'out_of_delivery_range', { max_km: 8 });
  const d = detail(s.id); const c = cat(s.category); const lines: Any[] = []; let needAge = false;
  for (const it of b.items) {
    const p = d.products.find((x: Any) => x.id === it.product_id); if (!p) throw new Err(422, 'invalid_item', { product_id: it.product_id });
    if (!p.available) throw new Err(409, 'item_unavailable', { product_id: p.id }); if (p.requires_prescription) throw new Err(422, 'prescription_required', { product_id: p.id });
    if (p.stock_qty != null && p.stock_qty < it.quantity) throw new Err(409, 'out_of_stock', { product_id: p.id });
    let unit = p.price_cents; const snap: Any[] = [];
    for (const og of p.options || []) { const chosen = og.choices.filter((ch: Any) => (it.options || []).includes(ch.id)); if (chosen.length < og.min_choices || chosen.length > og.max_choices) throw new Err(422, 'invalid_options', { product_id: p.id }); for (const ch of chosen) { unit += ch.price_delta_cents; snap.push({ option: og.name, choice: ch.label, price_delta_cents: ch.price_delta_cents }); } }
    if (p.age_restricted) needAge = true; lines.push({ p, unit, snap, quantity: it.quantity });
  }
  if ((needAge || c.age_restricted) && !b.confirm_age) throw new Err(422, 'age_confirmation_required');
  const sub = lines.reduce((a, l) => a + Math.round(l.unit * l.quantity), 0); if (sub < s.min_order_cents) throw new Err(422, 'below_minimum_order', { min_order_cents: s.min_order_cents });
  const fee = feeCents(k), total = sub + fee;
  if (b.payment_method === 'cash' && c.cod_limit_cents && total > c.cod_limit_cents) throw new Err(422, 'cod_limit_exceeded', { cod_limit_cents: c.cod_limit_cents });
  if (b.payment_method === 'card') throw new Err(402, 'payment_failed', { reason: 'card_payments_not_configured' });
  for (const l of lines) if (l.p.stock_qty != null) l.p.stock_qty -= l.quantity;
  const id = nextOrder++; const code = c.requires_delivery_code ? String(1000 + Math.floor(Math.random() * 9000)) : null;
  const o = { id, created: Date.now(), customer_id: u.id, store_id: s.id, courier_id: null as number | null, code, final: null as string | null, manual: null as string | null,
    public: { id, customer_id: u.id, store_id: s.id, status: 'placed', payment_method: b.payment_method, payment_status: 'pending_cash', subtotal_cents: sub, delivery_fee_cents: fee, total_cents: total, dest_line: b.address.line, dest_lat: b.address.lat, dest_lng: b.address.lng, notes: b.notes ?? null, allow_substitution: b.allow_substitution ? 1 : 0, substitution_notes: null, failure_reason: null, created_at: new Date().toISOString(),
      items: lines.map((l) => ({ product_id: l.p.id, name: l.p.name, unit: l.p.unit, unit_price_cents: l.unit, quantity: l.quantity, options_snapshot: l.snap })) } };
  orders.push(o); return { order: view(o, 'customer'), eta_minutes: eta(s.prep_minutes, k) };
}

function setStatus(o: Any, b: Any, u: Any) {
  need(u); if (!mine(u, o)) throw new Err(404, 'not_found'); const cur = status(o); const to = b.status;
  const ok: Record<string, Record<string, string[]>> = {
    placed: { accepted: ['merchant', 'admin'], rejected: ['merchant', 'admin'], cancelled: ['customer', 'admin'] },
    accepted: { preparing: ['merchant', 'admin'], cancelled: ['admin'] }, preparing: { ready: ['merchant', 'admin'], cancelled: ['admin'] },
    ready: { picked_up: ['courier', 'admin'], cancelled: ['admin'] }, picked_up: { delivered: ['courier', 'admin'], delivery_failed: ['courier', 'admin'] } };
  if (!ok[cur]?.[to]?.includes(u.role)) throw new Err(409, 'invalid_transition', { from: cur, to });
  if (to === 'delivered' && o.code && b.delivery_code !== o.code) throw new Err(409, 'bad_delivery_code');
  if (['cancelled', 'rejected', 'delivery_failed'].includes(to)) { o.final = to; o.public.failure_reason = b.reason ?? null; } else o.manual = to;
  return { order: view(o, u.role) };
}
