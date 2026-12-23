import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { openDb } from './db.js';
import { canTransition, haversineKm, MAX_DELIVERY_KM, computeTotals, etaMinutes } from './domain.js';
import { charge } from './payments.js';
import { CITIES, isInPalestine, isPalestinianPhone } from './palestine.js';

const phoneSchema = z.string().trim().transform((s) => s.replace(/[\s-]/g, '')).refine(isPalestinianPhone, {
  message: 'phone must be a Palestinian mobile number, e.g. +970599123456 or +972599123456',
});

export function buildApp({ db = openDb(), jwtSecret = process.env.JWT_SECRET } = {}) {
  if (!jwtSecret) {
    if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production');
    jwtSecret = 'dev-only-secret-change-me';
  }
  const app = Fastify({ logger: false });
  app.register(cors, { origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true });
  app.register(rateLimit, { global: false });

  const sign = (u) => jwt.sign({ sub: u.id, role: u.role }, jwtSecret, { expiresIn: '7d' });
  // is_deleted=0 so a token issued before account deletion stops working immediately
  const getUser = (id) => db.prepare('SELECT id,email,name,phone,role,restaurant_id FROM users WHERE id=? AND is_deleted=0').get(id);

  app.decorateRequest('user', null);
  app.addHook('preHandler', async (req) => {
    const h = req.headers.authorization;
    if (!h?.startsWith('Bearer ')) return;
    try {
      const p = jwt.verify(h.slice(7), jwtSecret);
      req.user = getUser(p.sub);
    } catch { /* invalid token => anonymous */ }
  });
  const auth = (...roles) => async (req, reply) => {
    if (!req.user) return reply.code(401).send({ error: 'unauthorized' });
    if (roles.length && !roles.includes(req.user.role)) return reply.code(403).send({ error: 'forbidden' });
  };
  app.setErrorHandler((err, req, reply) => {
    if (err instanceof z.ZodError) return reply.code(400).send({ error: 'validation', details: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`) });
    if (err.statusCode && err.statusCode < 500) return reply.code(err.statusCode).send({ error: err.message });
    console.error(err);
    reply.code(500).send({ error: 'internal' });
  });

  // ---------- auth ----------
  const registerSchema = z.object({
    email: z.string().email().max(120), password: z.string().min(8).max(100),
    name: z.string().min(1).max(80),
    // required for both roles allowed here: customers and couriers must be reachable by phone
    phone: phoneSchema,
    role: z.enum(['customer', 'courier']).default('customer'), // restaurant/admin are created by admins only
  });
  app.post('/auth/register', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = registerSchema.parse(req.body);
    const email = b.email.toLowerCase();
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return reply.code(409).send({ error: 'email_taken' });
    const r = db.prepare('INSERT INTO users (email,password_hash,name,phone,role) VALUES (?,?,?,?,?)')
      .run(email, bcrypt.hashSync(b.password, 10), b.name, b.phone, b.role);
    const user = getUser(Number(r.lastInsertRowid));
    return reply.code(201).send({ token: sign(user), user });
  });
  app.post('/auth/login', { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = z.object({ email: z.string().email(), password: z.string() }).parse(req.body);
    const row = db.prepare('SELECT * FROM users WHERE email=? AND is_deleted=0').get(b.email.toLowerCase());
    if (!row || !bcrypt.compareSync(b.password, row.password_hash)) return reply.code(401).send({ error: 'invalid_credentials' });
    const user = getUser(row.id);
    return { token: sign(user), user };
  });
  app.get('/me', { preHandler: auth() }, async (req) => ({ user: req.user }));

  // Account deletion (required by Apple/Google store policy). We anonymize the
  // user row in place rather than deleting it, because orders.customer_id,
  // order_events.actor_id etc. reference users(id) without ON DELETE CASCADE;
  // deleting the row would either violate that foreign key or orphan the
  // order history. Anonymizing keeps referential integrity intact while
  // removing personally-identifying data from the account and its past orders.
  app.delete('/me', { preHandler: auth() }, async (req) => {
    const id = req.user.id;
    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE users SET email=?, name=?, phone=NULL, password_hash=?, restaurant_id=NULL, is_deleted=1, deleted_at=datetime('now') WHERE id=?`)
        .run(`deleted-${id}@deleted.wasal.local`, 'مستخدم محذوف', bcrypt.hashSync(`deleted-${id}-${Date.now()}`, 10), id);
      if (req.user.role === 'customer') {
        // de-identify the delivery details of this customer's past orders; round
        // coordinates to ~1.1km so area-level stats still work without pinpointing a home
        db.prepare(`UPDATE orders SET dest_line='[عنوان محذوف بعد حذف الحساب]', dest_lat=ROUND(dest_lat,2), dest_lng=ROUND(dest_lng,2), notes=NULL WHERE customer_id=?`).run(id);
      }
      if (req.user.role === 'courier') {
        db.prepare('DELETE FROM courier_state WHERE courier_id=?').run(id);
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return { ok: true };
  });

  // ---------- cities (static reference data for clients: pickers, seeding) ----------
  app.get('/cities', async () => ({ cities: CITIES }));

  // ---------- reports (abuse / support, store requirement) ----------
  const reportSchema = z.object({
    category: z.enum(['abuse', 'support', 'bug', 'other']),
    message: z.string().min(3).max(2000),
    order_id: z.number().int().optional(),
    contact_email: z.string().email().max(120).optional(),
  });
  app.post('/reports', { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = reportSchema.parse(req.body);
    if (b.order_id != null) {
      const o = db.prepare('SELECT * FROM orders WHERE id=?').get(b.order_id);
      if (!o) return reply.code(422).send({ error: 'order_not_found' });
      if (req.user && !canSee(req.user, o)) return reply.code(403).send({ error: 'forbidden' });
    }
    const reporterId = req.user ? req.user.id : null;
    if (!reporterId && !b.contact_email) return reply.code(400).send({ error: 'contact_email_required_when_anonymous' });
    const r = db.prepare('INSERT INTO reports (reporter_id,contact_email,category,message,order_id) VALUES (?,?,?,?,?)')
      .run(reporterId, b.contact_email ?? null, b.category, b.message, b.order_id ?? null);
    return reply.code(201).send({ report: db.prepare('SELECT * FROM reports WHERE id=?').get(Number(r.lastInsertRowid)) });
  });

  // ---------- restaurants (public) ----------
  app.get('/restaurants', async (req) => {
    const q = z.object({ lat: z.coerce.number().optional(), lng: z.coerce.number().optional(), cuisine: z.string().optional(), city: z.string().optional(), search: z.string().max(50).optional() }).parse(req.query);
    let rows = db.prepare('SELECT * FROM restaurants').all();
    if (q.city) rows = rows.filter((r) => r.city_id === q.city);
    if (q.cuisine) rows = rows.filter((r) => r.cuisine.toLowerCase() === q.cuisine.toLowerCase());
    if (q.search) rows = rows.filter((r) => (r.name + ' ' + r.cuisine).toLowerCase().includes(q.search.toLowerCase()));
    rows = rows.map((r) => {
      if (q.lat == null || q.lng == null) return r;
      const km = haversineKm(q.lat, q.lng, r.lat, r.lng);
      return { ...r, distance_km: Math.round(km * 10) / 10, eta_minutes: etaMinutes(r.prep_minutes, km), deliverable: km <= MAX_DELIVERY_KM };
    });
    if (q.lat != null) rows.sort((a, b) => a.distance_km - b.distance_km);
    return { restaurants: rows };
  });
  app.get('/restaurants/:id', async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const r = db.prepare('SELECT * FROM restaurants WHERE id=?').get(id);
    if (!r) return reply.code(404).send({ error: 'not_found' });
    const menu = db.prepare('SELECT * FROM menu_items WHERE restaurant_id=? ORDER BY category,id').all(id);
    return { restaurant: r, menu };
  });

  // ---------- restaurant owner: menu & availability ----------
  const ownsRestaurant = (req, id) => req.user.role === 'admin' || req.user.restaurant_id === id;
  app.patch('/restaurants/:id', { preHandler: auth('restaurant', 'admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    if (!ownsRestaurant(req, id)) return reply.code(403).send({ error: 'forbidden' });
    const b = z.object({ is_open: z.boolean().optional(), prep_minutes: z.number().int().min(5).max(120).optional() }).parse(req.body);
    if (b.is_open !== undefined) db.prepare('UPDATE restaurants SET is_open=? WHERE id=?').run(b.is_open ? 1 : 0, id);
    if (b.prep_minutes !== undefined) db.prepare('UPDATE restaurants SET prep_minutes=? WHERE id=?').run(b.prep_minutes, id);
    return { restaurant: db.prepare('SELECT * FROM restaurants WHERE id=?').get(id) };
  });
  app.patch('/menu-items/:id', { preHandler: auth('restaurant', 'admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const item = db.prepare('SELECT * FROM menu_items WHERE id=?').get(id);
    if (!item) return reply.code(404).send({ error: 'not_found' });
    if (!ownsRestaurant(req, item.restaurant_id)) return reply.code(403).send({ error: 'forbidden' });
    const b = z.object({ available: z.boolean().optional(), price_cents: z.number().int().min(0).max(100000).optional() }).parse(req.body);
    if (b.available !== undefined) db.prepare('UPDATE menu_items SET available=? WHERE id=?').run(b.available ? 1 : 0, id);
    if (b.price_cents !== undefined) db.prepare('UPDATE menu_items SET price_cents=? WHERE id=?').run(b.price_cents, id);
    return { item: db.prepare('SELECT * FROM menu_items WHERE id=?').get(id) };
  });

  // ---------- addresses ----------
  app.get('/addresses', { preHandler: auth('customer') }, async (req) => ({ addresses: db.prepare('SELECT * FROM addresses WHERE user_id=?').all(req.user.id) }));
  app.post('/addresses', { preHandler: auth('customer') }, async (req, reply) => {
    const b = z.object({ label: z.string().min(1).max(30), line: z.string().min(3).max(200), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(req.body);
    if (!isInPalestine(b.lat, b.lng)) return reply.code(422).send({ error: 'address_outside_palestine' });
    const r = db.prepare('INSERT INTO addresses (user_id,label,line,lat,lng) VALUES (?,?,?,?,?)').run(req.user.id, b.label, b.line, b.lat, b.lng);
    return reply.code(201).send({ address: db.prepare('SELECT * FROM addresses WHERE id=?').get(Number(r.lastInsertRowid)) });
  });

  // ---------- orders ----------
  const orderView = (o) => {
    if (!o) return null;
    const items = db.prepare('SELECT menu_item_id,name,unit_price_cents,quantity FROM order_items WHERE order_id=?').all(o.id);
    const events = db.prepare('SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id').all(o.id);
    const rest = db.prepare('SELECT id,name,address,lat,lng FROM restaurants WHERE id=?').get(o.restaurant_id);
    let courier = null;
    if (o.courier_id && ['ready', 'picked_up', 'delivered'].includes(o.status)) {
      const u = db.prepare('SELECT name,phone FROM users WHERE id=?').get(o.courier_id);
      const s = db.prepare('SELECT lat,lng,updated_at FROM courier_state WHERE courier_id=?').get(o.courier_id);
      courier = { name: u?.name, phone: u?.phone, location: s?.lat != null ? s : null };
    }
    return { ...o, items, events, restaurant: rest, courier };
  };
  const logEvent = (orderId, status, actorId) => {
    db.prepare("UPDATE orders SET status=?, updated_at=datetime('now') WHERE id=?").run(status, orderId);
    db.prepare('INSERT INTO order_events (order_id,status,actor_id) VALUES (?,?,?)').run(orderId, status, actorId);
  };

  const placeSchema = z.object({
    restaurant_id: z.number().int(),
    items: z.array(z.object({ menu_item_id: z.number().int(), quantity: z.number().int().min(1).max(20) })).min(1).max(50),
    address: z.object({ line: z.string().min(3).max(200), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
    payment_method: z.enum(['cash', 'card']),
    card_token: z.string().max(100).optional(),
    notes: z.string().max(300).optional(),
  });
  app.post('/orders', { preHandler: auth('customer') }, async (req, reply) => {
    const b = placeSchema.parse(req.body);
    if (!isInPalestine(b.address.lat, b.address.lng)) return reply.code(422).send({ error: 'address_outside_palestine' });
    const rest = db.prepare('SELECT * FROM restaurants WHERE id=?').get(b.restaurant_id);
    if (!rest) return reply.code(404).send({ error: 'restaurant_not_found' });
    if (!rest.is_open) return reply.code(409).send({ error: 'restaurant_closed' });
    const km = haversineKm(b.address.lat, b.address.lng, rest.lat, rest.lng);
    if (km > MAX_DELIVERY_KM) return reply.code(422).send({ error: 'out_of_delivery_range', max_km: MAX_DELIVERY_KM });
    // prices are ALWAYS read from the database, never trusted from the client
    const merged = new Map();
    for (const i of b.items) merged.set(i.menu_item_id, (merged.get(i.menu_item_id) ?? 0) + i.quantity);
    const lines = [];
    for (const [id, quantity] of merged) {
      const m = db.prepare('SELECT * FROM menu_items WHERE id=? AND restaurant_id=?').get(id, rest.id);
      if (!m) return reply.code(422).send({ error: 'invalid_item', menu_item_id: id });
      if (!m.available) return reply.code(409).send({ error: 'item_unavailable', menu_item_id: id });
      lines.push({ menu_item_id: id, name: m.name, unit_price_cents: m.price_cents, quantity });
    }
    const totals = computeTotals(lines, km);
    if (totals.subtotal_cents < rest.min_order_cents) return reply.code(422).send({ error: 'below_minimum_order', min_order_cents: rest.min_order_cents });
    const pay = await charge(b.payment_method, totals.total_cents, b.card_token);
    if (!pay.ok) return reply.code(402).send({ error: 'payment_failed', reason: pay.reason });
    let orderId;
    db.exec('BEGIN');
    try {
      const r = db.prepare(`INSERT INTO orders (customer_id,restaurant_id,status,payment_method,payment_status,subtotal_cents,delivery_fee_cents,total_cents,dest_line,dest_lat,dest_lng,notes)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.user.id, rest.id, 'placed', b.payment_method, pay.status, totals.subtotal_cents, totals.delivery_fee_cents, totals.total_cents, b.address.line, b.address.lat, b.address.lng, b.notes ?? null);
      orderId = Number(r.lastInsertRowid);
      for (const l of lines) db.prepare('INSERT INTO order_items (order_id,menu_item_id,name,unit_price_cents,quantity) VALUES (?,?,?,?,?)').run(orderId, l.menu_item_id, l.name, l.unit_price_cents, l.quantity);
      db.prepare('INSERT INTO order_events (order_id,status,actor_id) VALUES (?,?,?)').run(orderId, 'placed', req.user.id);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    return reply.code(201).send({ order: orderView(o), eta_minutes: etaMinutes(rest.prep_minutes, km) });
  });

  const canSee = (u, o) =>
    u.role === 'admin' || (u.role === 'customer' && o.customer_id === u.id) ||
    (u.role === 'restaurant' && u.restaurant_id === o.restaurant_id) ||
    (u.role === 'courier' && o.courier_id === u.id);

  app.get('/orders', { preHandler: auth() }, async (req) => {
    const u = req.user; let rows;
    if (u.role === 'customer') rows = db.prepare('SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC').all(u.id);
    else if (u.role === 'restaurant') rows = db.prepare('SELECT * FROM orders WHERE restaurant_id=? ORDER BY id DESC').all(u.restaurant_id);
    else if (u.role === 'courier') rows = db.prepare('SELECT * FROM orders WHERE courier_id=? ORDER BY id DESC').all(u.id);
    else rows = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all();
    return { orders: rows.map(orderView) };
  });
  app.get('/orders/:id', { preHandler: auth() }, async (req, reply) => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(z.coerce.number().int().parse(req.params.id));
    if (!o || !canSee(req.user, o)) return reply.code(404).send({ error: 'not_found' }); // 404 avoids leaking existence
    return { order: orderView(o) };
  });
  app.post('/orders/:id/status', { preHandler: auth() }, async (req, reply) => {
    const { status } = z.object({ status: z.string() }).parse(req.body);
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(z.coerce.number().int().parse(req.params.id));
    if (!o || !canSee(req.user, o)) return reply.code(404).send({ error: 'not_found' });
    if (!canTransition(o.status, status, req.user.role)) return reply.code(409).send({ error: 'invalid_transition', from: o.status, to: status });
    if (status === 'picked_up' && o.courier_id !== req.user.id && req.user.role !== 'admin') return reply.code(403).send({ error: 'not_your_order' });
    logEvent(o.id, status, req.user.id);
    if (status === 'delivered' && o.payment_method === 'cash') db.prepare("UPDATE orders SET payment_status='paid' WHERE id=?").run(o.id);
    return { order: orderView(db.prepare('SELECT * FROM orders WHERE id=?').get(o.id)) };
  });

  // ---------- courier ----------
  app.post('/courier/state', { preHandler: auth('courier') }, async (req) => {
    const b = z.object({ online: z.boolean(), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional() }).parse(req.body);
    db.prepare(`INSERT INTO courier_state (courier_id,online,lat,lng,updated_at) VALUES (?,?,?,?,datetime('now'))
      ON CONFLICT(courier_id) DO UPDATE SET online=excluded.online, lat=COALESCE(excluded.lat,lat), lng=COALESCE(excluded.lng,lng), updated_at=datetime('now')`)
      .run(req.user.id, b.online ? 1 : 0, b.lat ?? null, b.lng ?? null);
    return { ok: true };
  });
  app.get('/courier/available', { preHandler: auth('courier') }, async (req) => {
    const s = db.prepare('SELECT * FROM courier_state WHERE courier_id=?').get(req.user.id);
    if (!s?.online) return { orders: [] };
    const rows = db.prepare("SELECT * FROM orders WHERE courier_id IS NULL AND status IN ('accepted','preparing','ready') ORDER BY id").all();
    const out = rows.map((o) => {
      const r = db.prepare('SELECT name,address,lat,lng FROM restaurants WHERE id=?').get(o.restaurant_id);
      const toRestaurantKm = s.lat != null ? haversineKm(s.lat, s.lng, r.lat, r.lng) : null;
      return { id: o.id, status: o.status, restaurant: r, dest_line: o.dest_line, delivery_fee_cents: o.delivery_fee_cents, to_restaurant_km: toRestaurantKm == null ? null : Math.round(toRestaurantKm * 10) / 10 };
    }).filter((o) => o.to_restaurant_km == null || o.to_restaurant_km <= 10);
    return { orders: out };
  });
  app.post('/courier/orders/:id/claim', { preHandler: auth('courier') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const s = db.prepare('SELECT online FROM courier_state WHERE courier_id=?').get(req.user.id);
    if (!s?.online) return reply.code(409).send({ error: 'go_online_first' });
    // atomic claim: only one courier can win
    const r = db.prepare("UPDATE orders SET courier_id=?, updated_at=datetime('now') WHERE id=? AND courier_id IS NULL AND status IN ('accepted','preparing','ready')").run(req.user.id, id);
    if (r.changes === 0) return reply.code(409).send({ error: 'already_taken_or_unavailable' });
    return { order: orderView(db.prepare('SELECT * FROM orders WHERE id=?').get(id)) };
  });
  app.post('/courier/location', { preHandler: auth('courier') }, async (req) => {
    const b = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(req.body);
    db.prepare(`INSERT INTO courier_state (courier_id,online,lat,lng,updated_at) VALUES (?,1,?,?,datetime('now'))
      ON CONFLICT(courier_id) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,updated_at=datetime('now')`).run(req.user.id, b.lat, b.lng);
    return { ok: true };
  });

  // ---------- admin ----------
  app.get('/admin/stats', { preHandler: auth('admin') }, async () => ({
    orders: db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all(),
    revenue_cents: db.prepare("SELECT COALESCE(SUM(total_cents),0) AS s FROM orders WHERE status='delivered'").get().s,
    users: db.prepare('SELECT role, COUNT(*) AS n FROM users GROUP BY role').all(),
  }));
  app.get('/health', async () => ({ ok: true }));
  return app;
}
