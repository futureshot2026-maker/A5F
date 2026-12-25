import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { openDb } from './db.js';
import { canTransition, haversineKm, MAX_DELIVERY_KM, computeTotals, etaMinutes, isValidQuantity, generateDeliveryCode, MAX_DELIVERY_CODE_ATTEMPTS, MAX_ACTIVE_ORDERS_PER_COURIER, isLocationStale, matchRoadReport, ROAD_REPORT_KINDS, MAX_ROAD_REPORT_RADIUS_M, MAX_ROAD_REPORT_EXTRA_MINUTES, MAX_ROAD_REPORT_TTL_MINUTES, STAMP_GOAL_MIN, STAMP_GOAL_MAX } from './domain.js';
import { charge } from './payments.js';
import { CITIES, isInPalestine, isPalestinianPhone } from './palestine.js';

const phoneSchema = z.string().trim().transform((s) => s.replace(/[\s-]/g, '')).refine(isPalestinianPhone, {
  message: 'phone must be a Palestinian mobile number, e.g. +970599123456 or +972599123456',
});
const UNIT_ENUM = z.enum(['piece', 'kg', 'g', 'l', 'ml']);
const productCreateSchema = z.object({
  category: z.string().min(1).max(40),
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  price_cents: z.number().int().min(0).max(100000000),
  sku: z.string().max(60).optional(),
  unit: UNIT_ENUM.default('piece'),
  stock_qty: z.number().int().min(0).optional(),
  image_emoji: z.string().max(8).optional(),
  requires_prescription: z.boolean().optional(),
  age_restricted: z.boolean().optional(),
  brand: z.string().max(60).optional(),
});

export async function buildApp({ db = openDb(), jwtSecret = process.env.JWT_SECRET } = {}) {
  if (!jwtSecret) {
    if (process.env.NODE_ENV === 'production') throw new Error('JWT_SECRET is required in production');
    jwtSecret = 'dev-only-secret-change-me';
  }
  const app = Fastify({ logger: false });
  app.register(cors, { origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true });
  // MUST be awaited before any route is declared below: @fastify/rate-limit
  // attaches its per-route throttle via an `onRoute` hook that only applies
  // to routes declared AFTER the hook exists. Fastify's `.register()` just
  // queues the plugin for later (not synchronously run), so every
  // `config: { rateLimit: {...} }` below was silently a no-op until this
  // `await` was added (found during the JWA-75 Wave 3 abuse review — see
  // QA_REPORT_WAVE3.md: all 11 requests in the repro got 201, none 429).
  await app.register(rateLimit, { global: false });

  const sign = (u) => jwt.sign({ sub: u.id, role: u.role }, jwtSecret, { expiresIn: '7d' });
  // is_deleted=0 so a token issued before account deletion stops working immediately
  const getUser = (id) => db.prepare('SELECT id,email,name,phone,role,store_id FROM users WHERE id=? AND is_deleted=0').get(id);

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
    role: z.enum(['customer', 'courier']).default('customer'), // merchant/admin are created by admins only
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
      db.prepare(`UPDATE users SET email=?, name=?, phone=NULL, password_hash=?, store_id=NULL, is_deleted=1, deleted_at=datetime('now') WHERE id=?`)
        .run(`deleted-${id}@deleted.elak.local`, 'مستخدم محذوف', bcrypt.hashSync(`deleted-${id}-${Date.now()}`, 10), id);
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

  // ---------- categories (static reference data: slug, names, icon, business rules) ----------
  app.get('/categories', async () => ({ categories: db.prepare('SELECT * FROM store_categories ORDER BY slug').all() }));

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

  // ---------- road reports (Wave 3 #1: couriers/merchants/admin flag a
  // closure/checkpoint-delay/outage so ETA stays honest instead of a
  // straight-line guess; research/rewan.md #10) ----------
  const activeRoadReports = () => db.prepare("SELECT * FROM road_reports WHERE expires_at > datetime('now')").all();
  const roadReportSchema = z.object({
    city_id: z.string().min(1).max(40),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    radius_m: z.number().int().min(1).max(MAX_ROAD_REPORT_RADIUS_M),
    kind: z.enum(ROAD_REPORT_KINDS),
    extra_minutes: z.number().int().min(1).max(MAX_ROAD_REPORT_EXTRA_MINUTES),
    ttl_minutes: z.number().int().min(1).max(MAX_ROAD_REPORT_TTL_MINUTES),
  });
  app.post('/road-reports', { preHandler: auth('courier', 'merchant', 'admin'), config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = roadReportSchema.parse(req.body);
    if (!isInPalestine(b.lat, b.lng)) return reply.code(422).send({ error: 'location_outside_palestine' });
    const r = db.prepare(`INSERT INTO road_reports (reporter_id,city_id,lat,lng,radius_m,kind,extra_minutes,ttl_minutes,expires_at)
      VALUES (?,?,?,?,?,?,?,?,datetime('now',?))`)
      .run(req.user.id, b.city_id, b.lat, b.lng, b.radius_m, b.kind, b.extra_minutes, b.ttl_minutes, `+${b.ttl_minutes} minutes`);
    return reply.code(201).send({ road_report: db.prepare('SELECT * FROM road_reports WHERE id=?').get(Number(r.lastInsertRowid)) });
  });
  app.get('/road-reports', async (req) => {
    const q = z.object({ city_id: z.string().max(40).optional() }).parse(req.query);
    let rows = activeRoadReports();
    if (q.city_id) rows = rows.filter((r) => r.city_id === q.city_id);
    return { road_reports: rows };
  });
  app.delete('/road-reports/:id', { preHandler: auth('admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const r = db.prepare('DELETE FROM road_reports WHERE id=?').run(id);
    if (r.changes === 0) return reply.code(404).send({ error: 'not_found' });
    return { ok: true };
  });

  // ---------- stores (public) ----------
  const withOptions = (p) => ({
    ...p,
    options: db.prepare('SELECT * FROM product_options WHERE product_id=?').all(p.id)
      .map((o) => ({ ...o, choices: db.prepare('SELECT * FROM product_option_choices WHERE option_id=?').all(o.id) })),
  });
  app.get('/stores', async (req) => {
    const q = z.object({
      lat: z.coerce.number().optional(), lng: z.coerce.number().optional(),
      category: z.string().optional(), search: z.string().max(50).optional(), mall_id: z.coerce.number().int().optional(),
    }).parse(req.query);
    let rows = db.prepare('SELECT * FROM stores').all();
    // child-of-a-mall stores are hidden from the general listing unless
    // explicitly requested via mall_id (that's how the mall screen lists them)
    rows = q.mall_id != null ? rows.filter((s) => s.mall_id === q.mall_id) : rows.filter((s) => s.mall_id == null);
    if (q.category) rows = rows.filter((s) => s.category === q.category);
    if (q.search) rows = rows.filter((s) => s.name.toLowerCase().includes(q.search.toLowerCase()));
    const reports = q.lat != null && q.lng != null ? activeRoadReports() : [];
    rows = rows.map((s) => {
      if (q.lat == null || q.lng == null) return s;
      const km = haversineKm(q.lat, q.lng, s.lat, s.lng);
      // simple haversine check against the route midpoint — no real routing
      // engine exists here, so this is honest "best effort", not precise ETA.
      const match = matchRoadReport(reports, q.lat, q.lng, s.lat, s.lng);
      return {
        ...s, distance_km: Math.round(km * 10) / 10,
        eta_minutes: etaMinutes(s.prep_minutes, km) + (match?.extra_minutes ?? 0),
        eta_reason: match?.kind ?? null,
        deliverable: s.category !== 'mall' && km <= MAX_DELIVERY_KM,
      };
    });
    if (q.lat != null) rows.sort((a, b) => a.distance_km - b.distance_km);
    return { stores: rows };
  });
  app.get('/stores/:id', async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const s = db.prepare('SELECT * FROM stores WHERE id=?').get(id);
    if (!s) return reply.code(404).send({ error: 'not_found' });
    const products = db.prepare('SELECT * FROM products WHERE store_id=? ORDER BY category,id').all(id).map(withOptions);
    const children = s.category === 'mall' ? db.prepare('SELECT * FROM stores WHERE mall_id=?').all(id) : [];
    const category_info = db.prepare('SELECT * FROM store_categories WHERE slug=?').get(s.category);
    return { store: { ...s, category_info }, products, children };
  });
  app.get('/search', async (req) => {
    const q = z.object({ q: z.string().min(1).max(60), lat: z.coerce.number().optional(), lng: z.coerce.number().optional() }).parse(req.query);
    const term = `%${q.q.toLowerCase()}%`;
    let stores = db.prepare('SELECT * FROM stores WHERE mall_id IS NULL AND lower(name) LIKE ?').all(term);
    const products = db.prepare(`SELECT p.id,p.store_id,p.category,p.name,p.price_cents,p.unit,p.image_emoji,p.brand,p.available,s.name AS store_name
      FROM products p JOIN stores s ON s.id = p.store_id WHERE lower(p.name) LIKE ? OR lower(COALESCE(p.brand,'')) LIKE ?`).all(term, term);
    if (q.lat != null && q.lng != null) {
      stores = stores.map((s) => ({ ...s, distance_km: Math.round(haversineKm(q.lat, q.lng, s.lat, s.lng) * 10) / 10 }));
      stores.sort((a, b) => a.distance_km - b.distance_km);
    }
    return { stores, products };
  });

  // ---------- merchant/admin: store & product management ----------
  const ownsStore = (req, id) => req.user.role === 'admin' || req.user.store_id === id;
  app.patch('/stores/:id', { preHandler: auth('merchant', 'admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    if (!ownsStore(req, id)) return reply.code(403).send({ error: 'forbidden' });
    const b = z.object({
      is_open: z.boolean().optional(), prep_minutes: z.number().int().min(0).max(180).optional(),
      opening_hours: z.string().max(1000).optional(), phone: phoneSchema.optional(),
      // Wave 3 #2: merchant-funded stamp card. null clears/disables it; a
      // number re-enables/changes it, always within STAMP_GOAL_MIN..MAX.
      stamp_goal: z.number().int().min(STAMP_GOAL_MIN).max(STAMP_GOAL_MAX).nullable().optional(),
      stamp_reward_cents: z.number().int().min(0).max(100000000).optional(),
    }).parse(req.body);
    const sets = [], vals = [];
    for (const [k, v] of Object.entries(b)) { sets.push(`${k}=?`); vals.push(typeof v === 'boolean' ? (v ? 1 : 0) : v); }
    if (sets.length) { vals.push(id); db.prepare(`UPDATE stores SET ${sets.join(',')} WHERE id=?`).run(...vals); }
    return { store: db.prepare('SELECT * FROM stores WHERE id=?').get(id) };
  });
  app.post('/stores/:id/products', { preHandler: auth('merchant', 'admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    if (!ownsStore(req, id)) return reply.code(403).send({ error: 'forbidden' });
    const store = db.prepare('SELECT * FROM stores WHERE id=?').get(id);
    if (!store) return reply.code(404).send({ error: 'not_found' });
    if (store.category === 'mall') return reply.code(422).send({ error: 'mall_cannot_have_products' });
    const b = productCreateSchema.parse(req.body);
    const r = db.prepare(`INSERT INTO products (store_id,category,name,description,price_cents,sku,unit,stock_qty,image_emoji,requires_prescription,age_restricted,brand)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, b.category, b.name, b.description ?? null, b.price_cents, b.sku ?? null, b.unit, b.stock_qty ?? null, b.image_emoji ?? null, b.requires_prescription ? 1 : 0, b.age_restricted ? 1 : 0, b.brand ?? null);
    return reply.code(201).send({ product: db.prepare('SELECT * FROM products WHERE id=?').get(Number(r.lastInsertRowid)) });
  });
  app.patch('/products/:id', { preHandler: auth('merchant', 'admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const p = db.prepare('SELECT * FROM products WHERE id=?').get(id);
    if (!p) return reply.code(404).send({ error: 'not_found' });
    if (!ownsStore(req, p.store_id)) return reply.code(403).send({ error: 'forbidden' });
    const b = z.object({
      name: z.string().min(1).max(120).optional(), description: z.string().max(500).optional(),
      price_cents: z.number().int().min(0).max(100000000).optional(), stock_qty: z.number().int().min(0).nullable().optional(),
      available: z.boolean().optional(), unit: UNIT_ENUM.optional(), brand: z.string().max(60).optional(), sku: z.string().max(60).optional(),
    }).parse(req.body);
    const sets = [], vals = [];
    for (const [k, v] of Object.entries(b)) { sets.push(`${k}=?`); vals.push(typeof v === 'boolean' ? (v ? 1 : 0) : v); }
    if (sets.length) { vals.push(id); db.prepare(`UPDATE products SET ${sets.join(',')} WHERE id=?`).run(...vals); }
    return { product: db.prepare('SELECT * FROM products WHERE id=?').get(id) };
  });
  app.delete('/products/:id', { preHandler: auth('merchant', 'admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const p = db.prepare('SELECT * FROM products WHERE id=?').get(id);
    if (!p) return reply.code(404).send({ error: 'not_found' });
    if (!ownsStore(req, p.store_id)) return reply.code(403).send({ error: 'forbidden' });
    const referenced = db.prepare('SELECT 1 FROM order_items WHERE product_id=? LIMIT 1').get(id);
    if (referenced) {
      db.prepare('UPDATE products SET available=0 WHERE id=?').run(id);
      return { product: db.prepare('SELECT * FROM products WHERE id=?').get(id), soft_deleted: true };
    }
    db.prepare('DELETE FROM products WHERE id=?').run(id);
    return { ok: true };
  });
  app.post('/merchant/products/bulk', { preHandler: auth('merchant', 'admin') }, async (req, reply) => {
    const b = z.object({ store_id: z.number().int().optional(), products: z.array(productCreateSchema).min(1).max(500) }).parse(req.body);
    const storeId = req.user.role === 'admin' ? b.store_id : req.user.store_id;
    if (!storeId) return reply.code(400).send({ error: 'store_id_required' });
    if (!ownsStore(req, storeId)) return reply.code(403).send({ error: 'forbidden' });
    const store = db.prepare('SELECT * FROM stores WHERE id=?').get(storeId);
    if (!store) return reply.code(404).send({ error: 'not_found' });
    const insert = db.prepare(`INSERT INTO products (store_id,category,name,description,price_cents,sku,unit,stock_qty,image_emoji,requires_prescription,age_restricted,brand)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
    let created = 0;
    db.exec('BEGIN');
    try {
      for (const p of b.products) {
        insert.run(storeId, p.category, p.name, p.description ?? null, p.price_cents, p.sku ?? null, p.unit, p.stock_qty ?? null, p.image_emoji ?? null, p.requires_prescription ? 1 : 0, p.age_restricted ? 1 : 0, p.brand ?? null);
        created += 1;
      }
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return reply.code(201).send({ created });
  });

  // ---------- addresses ----------
  app.get('/addresses', { preHandler: auth('customer') }, async (req) => ({ addresses: db.prepare('SELECT * FROM addresses WHERE user_id=?').all(req.user.id) }));
  app.post('/addresses', { preHandler: auth('customer') }, async (req, reply) => {
    const b = z.object({ label: z.string().min(1).max(30), line: z.string().min(3).max(200), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(req.body);
    if (!isInPalestine(b.lat, b.lng)) return reply.code(422).send({ error: 'address_outside_palestine' });
    const r = db.prepare('INSERT INTO addresses (user_id,label,line,lat,lng) VALUES (?,?,?,?,?)').run(req.user.id, b.label, b.line, b.lat, b.lng);
    return reply.code(201).send({ address: db.prepare('SELECT * FROM addresses WHERE id=?').get(Number(r.lastInsertRowid)) });
  });

  // ---------- stamp card (Wave 3 #2) ----------
  app.get('/me/stamps', { preHandler: auth('customer') }, async (req) => ({
    stamps: db.prepare(`SELECT st.store_id, s.name AS store_name, st.count, s.stamp_goal, s.stamp_reward_cents
      FROM stamps st JOIN stores s ON s.id = st.store_id WHERE st.customer_id=? ORDER BY s.name`).all(req.user.id),
  }));

  // ---------- orders ----------
  const orderView = (o, req) => {
    if (!o) return null;
    const items = db.prepare(`SELECT id,product_id,name,unit,unit_price_cents,quantity,options_snapshot,
      substitution_state,substitute_product_id,substitute_name,substitute_price_delta_cents FROM order_items WHERE order_id=?`).all(o.id)
      .map((it) => ({ ...it, options_snapshot: it.options_snapshot ? JSON.parse(it.options_snapshot) : [] }));
    const events = db.prepare('SELECT status,created_at FROM order_events WHERE order_id=? ORDER BY id').all(o.id);
    const store = db.prepare('SELECT id,name,address,lat,lng,category FROM stores WHERE id=?').get(o.store_id);
    let courier = null;
    if (o.courier_id && ['ready', 'picked_up', 'delivered'].includes(o.status)) {
      const u = db.prepare('SELECT name,phone FROM users WHERE id=?').get(o.courier_id);
      const s = db.prepare('SELECT lat,lng,updated_at FROM courier_state WHERE courier_id=?').get(o.courier_id);
      courier = { name: u?.name, phone: u?.phone, location: s?.lat != null ? { ...s, stale: isLocationStale(s.updated_at) } : null };
    }
    const isOwnerCustomer = Boolean(req?.user && req.user.role === 'customer' && req.user.id === o.customer_id);
    // Merchant/admin need to call the customer about their own order (SPEC_MULTISTORE.md "زر اتصال"
    // on the merchant orders inbox) — customer_id alone (passed through via ...rest) isn't enough.
    let customer = null;
    if (req?.user && ['merchant', 'admin'].includes(req.user.role)) {
      const cu = db.prepare('SELECT name,phone FROM users WHERE id=?').get(o.customer_id);
      customer = cu ? { name: cu.name, phone: cu.phone } : null;
    }
    const { delivery_code, bad_delivery_code_attempts, delivery_code_locked, ...rest } = o;
    return { ...rest, delivery_code: isOwnerCustomer ? delivery_code : undefined, delivery_code_locked: Boolean(delivery_code_locked), items, events, store, courier, customer };
  };
  const logEvent = (orderId, status, actorId) => {
    db.prepare("UPDATE orders SET status=?, updated_at=datetime('now') WHERE id=?").run(status, orderId);
    db.prepare('INSERT INTO order_events (order_id,status,actor_id) VALUES (?,?,?)').run(orderId, status, actorId);
  };

  const orderItemSchema = z.object({
    product_id: z.number().int(),
    quantity: z.number().positive().max(1000),
    options: z.array(z.number().int()).max(10).optional(),
  });
  const placeSchema = z.object({
    store_id: z.number().int(),
    items: z.array(orderItemSchema).min(1).max(50),
    address: z.object({ line: z.string().min(3).max(200), lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }),
    payment_method: z.enum(['cash', 'card']),
    card_token: z.string().max(100).optional(),
    notes: z.string().max(300).optional(),
    allow_substitution: z.boolean().optional(),
    substitution_notes: z.string().max(300).optional(),
    // Nearest recognizable landmark (mosque, pharmacy, school...), since official
    // street addressing is often unreliable — shown to merchant/courier alongside dest_line.
    dest_landmark: z.string().max(120).optional(),
    confirm_age: z.boolean().optional(),
  });
  app.post('/orders', { preHandler: auth('customer'), config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }, async (req, reply) => {
    const b = placeSchema.parse(req.body);
    if (!isInPalestine(b.address.lat, b.address.lng)) return reply.code(422).send({ error: 'address_outside_palestine' });
    const store = db.prepare('SELECT * FROM stores WHERE id=?').get(b.store_id);
    if (!store) return reply.code(404).send({ error: 'store_not_found' });
    if (store.category === 'mall') return reply.code(422).send({ error: 'cannot_order_from_mall' });
    if (!store.is_open) return reply.code(409).send({ error: 'store_closed' });
    const cat = db.prepare('SELECT * FROM store_categories WHERE slug=?').get(store.category);
    const km = haversineKm(b.address.lat, b.address.lng, store.lat, store.lng);
    if (km > MAX_DELIVERY_KM) return reply.code(422).send({ error: 'out_of_delivery_range', max_km: MAX_DELIVERY_KM });

    // prices are ALWAYS read from the database, never trusted from the client
    const lines = [];
    let anyAgeRestricted = false;
    for (const i of b.items) {
      const p = db.prepare('SELECT * FROM products WHERE id=? AND store_id=?').get(i.product_id, store.id);
      if (!p) return reply.code(422).send({ error: 'invalid_item', product_id: i.product_id });
      if (!p.available) return reply.code(409).send({ error: 'item_unavailable', product_id: i.product_id });
      if (p.requires_prescription) return reply.code(422).send({ error: 'prescription_required', product_id: i.product_id });
      if (!isValidQuantity(p.unit, i.quantity)) return reply.code(422).send({ error: 'invalid_quantity', product_id: i.product_id, unit: p.unit });
      if (p.stock_qty != null && i.quantity > p.stock_qty) return reply.code(409).send({ error: 'out_of_stock', product_id: i.product_id });
      if (p.age_restricted) anyAgeRestricted = true;

      const groups = db.prepare('SELECT * FROM product_options WHERE product_id=?').all(p.id);
      const chosenIds = new Set(i.options ?? []);
      let priceDelta = 0;
      const snapshot = [];
      for (const g of groups) {
        const choices = db.prepare('SELECT * FROM product_option_choices WHERE option_id=?').all(g.id);
        const picked = choices.filter((c) => chosenIds.has(c.id));
        if (picked.length < g.min_choices || picked.length > g.max_choices) {
          return reply.code(422).send({ error: 'invalid_options', product_id: p.id, option: g.name });
        }
        for (const c of picked) {
          priceDelta += c.price_delta_cents;
          snapshot.push({ option_id: g.id, option_name: g.name, choice_id: c.id, label: c.label, price_delta_cents: c.price_delta_cents });
          chosenIds.delete(c.id);
        }
      }
      if (chosenIds.size > 0) return reply.code(422).send({ error: 'invalid_options', product_id: p.id });

      lines.push({ product_id: p.id, name: p.name, unit: p.unit, unit_price_cents: p.price_cents + priceDelta, quantity: i.quantity, options_snapshot: snapshot });
    }
    if (anyAgeRestricted && !b.confirm_age) return reply.code(422).send({ error: 'age_confirmation_required' });

    const totals = computeTotals(lines, km);
    if (totals.subtotal_cents < store.min_order_cents) return reply.code(422).send({ error: 'below_minimum_order', min_order_cents: store.min_order_cents });

    // Wave 3 #2: stamp card reward. Goal reached on a PRIOR delivered order
    // (count incremented in POST /orders/:id/status) earns a discount on
    // THIS order, capped so it can never exceed this order's own subtotal
    // (no negative totals) — the cycle resets only once actually redeemed,
    // in the transaction below.
    const stampRow = store.stamp_goal != null
      ? db.prepare('SELECT count FROM stamps WHERE customer_id=? AND store_id=?').get(req.user.id, store.id)
      : null;
    const stampGoalReached = Boolean(stampRow && stampRow.count >= store.stamp_goal);
    const loyaltyDiscountCents = stampGoalReached ? Math.min(store.stamp_reward_cents ?? 0, totals.subtotal_cents) : 0;
    totals.total_cents -= loyaltyDiscountCents;

    if (cat.cod_limit_cents != null && totals.total_cents > cat.cod_limit_cents) {
      // card is OFF by default, so this is effectively "refused online" for every payment method
      return reply.code(422).send({ error: 'cod_limit_exceeded', cod_limit_cents: cat.cod_limit_cents, message: 'يرجى زيارة المتجر أو الاتصال به لإتمام طلبيات بهذا الحجم' });
    }
    const pay = await charge(b.payment_method, totals.total_cents, b.card_token);
    if (!pay.ok) return reply.code(402).send({ error: 'payment_failed', reason: pay.reason });

    const allowSubstitution = b.allow_substitution && cat.allows_substitution ? 1 : 0;
    const deliveryCode = cat.requires_delivery_code ? generateDeliveryCode() : null;

    let orderId;
    // Provisional until re-verified inside the transaction below (abuse fix,
    // JWA-75 QA pass): the eligibility read above happens before `await
    // charge`, which yields the event loop — a theoretical opening for two
    // concurrent orders from the same customer to both read
    // stampGoalReached=true and both get the discount before either's reset
    // commits, double-spending one earned cycle (see test/api.test.js's
    // "double-redeem" test for how this was checked: confirmed with an
    // isolated repro of the same read/await/write shape, not reproduced
    // end-to-end through this exact route under this test suite's
    // Promise.all+inject() harness). finalLoyaltyDiscountCents/
    // finalTotalCents are only settled once we're past the last await, in
    // the fully synchronous stretch no other request's handler can
    // interleave with, closing the opening regardless.
    let finalLoyaltyDiscountCents = loyaltyDiscountCents;
    let finalTotalCents = totals.total_cents;
    db.exec('BEGIN');
    try {
      // stock out-of-stock check + decrement happen atomically with the order insert
      for (const l of lines) {
        const current = db.prepare('SELECT stock_qty FROM products WHERE id=?').get(l.product_id);
        if (current.stock_qty != null) {
          if (l.quantity > current.stock_qty) throw Object.assign(new Error('out_of_stock'), { code: 'out_of_stock', product_id: l.product_id });
          db.prepare('UPDATE products SET stock_qty = stock_qty - ? WHERE id=?').run(l.quantity, l.product_id);
        }
      }
      if (stampGoalReached) {
        const freshStamp = db.prepare('SELECT count FROM stamps WHERE customer_id=? AND store_id=?').get(req.user.id, store.id);
        if (freshStamp && freshStamp.count >= store.stamp_goal) {
          // reward consumed: reset the cycle now, atomically with the order that redeemed it
          db.prepare("UPDATE stamps SET count=0, updated_at=datetime('now') WHERE customer_id=? AND store_id=?").run(req.user.id, store.id);
        } else {
          // a concurrent order already redeemed this cycle between our first read and here
          finalLoyaltyDiscountCents = 0;
          finalTotalCents = totals.subtotal_cents + totals.delivery_fee_cents;
        }
      }
      const r = db.prepare(`INSERT INTO orders (customer_id,store_id,status,payment_method,payment_status,subtotal_cents,delivery_fee_cents,total_cents,dest_line,dest_lat,dest_lng,dest_landmark,notes,allow_substitution,substitution_notes,delivery_code,loyalty_discount_cents)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(req.user.id, store.id, 'placed', b.payment_method, pay.status, totals.subtotal_cents, totals.delivery_fee_cents, finalTotalCents, b.address.line, b.address.lat, b.address.lng, b.dest_landmark ?? null, b.notes ?? null, allowSubstitution, b.substitution_notes ?? null, deliveryCode, finalLoyaltyDiscountCents);
      orderId = Number(r.lastInsertRowid);
      for (const l of lines) db.prepare('INSERT INTO order_items (order_id,product_id,name,unit,unit_price_cents,quantity,options_snapshot) VALUES (?,?,?,?,?,?,?)')
        .run(orderId, l.product_id, l.name, l.unit, l.unit_price_cents, l.quantity, l.options_snapshot.length ? JSON.stringify(l.options_snapshot) : null);
      db.prepare('INSERT INTO order_events (order_id,status,actor_id) VALUES (?,?,?)').run(orderId, 'placed', req.user.id);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      if (e.code === 'out_of_stock') return reply.code(409).send({ error: 'out_of_stock', product_id: e.product_id });
      throw e;
    }
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    // simple haversine check against the route midpoint, same honest "best effort" as GET /stores
    const roadMatch = matchRoadReport(activeRoadReports(), b.address.lat, b.address.lng, store.lat, store.lng);
    return reply.code(201).send({
      order: orderView(o, req),
      eta_minutes: etaMinutes(store.prep_minutes, km) + (roadMatch?.extra_minutes ?? 0),
      eta_reason: roadMatch?.kind ?? null,
    });
  });

  const canSee = (u, o) =>
    u.role === 'admin' || (u.role === 'customer' && o.customer_id === u.id) ||
    (u.role === 'merchant' && u.store_id === o.store_id) ||
    (u.role === 'courier' && o.courier_id === u.id);

  app.get('/orders', { preHandler: auth() }, async (req) => {
    const u = req.user; let rows;
    if (u.role === 'customer') rows = db.prepare('SELECT * FROM orders WHERE customer_id=? ORDER BY id DESC').all(u.id);
    else if (u.role === 'merchant') rows = db.prepare('SELECT * FROM orders WHERE store_id=? ORDER BY id DESC').all(u.store_id);
    else if (u.role === 'courier') rows = db.prepare('SELECT * FROM orders WHERE courier_id=? ORDER BY id DESC').all(u.id);
    else rows = db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all();
    return { orders: rows.map((o) => orderView(o, req)) };
  });
  app.get('/orders/:id', { preHandler: auth() }, async (req, reply) => {
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(z.coerce.number().int().parse(req.params.id));
    if (!o || !canSee(req.user, o)) return reply.code(404).send({ error: 'not_found' }); // 404 avoids leaking existence
    return { order: orderView(o, req) };
  });
  const statusSchema = z.object({ status: z.string(), delivery_code: z.string().max(10).optional(), reason: z.string().max(300).optional() });
  app.post('/orders/:id/status', { preHandler: auth() }, async (req, reply) => {
    const b = statusSchema.parse(req.body);
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(z.coerce.number().int().parse(req.params.id));
    if (!o || !canSee(req.user, o)) return reply.code(404).send({ error: 'not_found' });
    if (!canTransition(o.status, b.status, req.user.role)) return reply.code(409).send({ error: 'invalid_transition', from: o.status, to: b.status });
    if (b.status === 'picked_up' && o.courier_id !== req.user.id && req.user.role !== 'admin') return reply.code(403).send({ error: 'not_your_order' });

    if (b.status === 'delivered' && req.user.role === 'courier') {
      const store = db.prepare('SELECT category FROM stores WHERE id=?').get(o.store_id);
      const cat = db.prepare('SELECT requires_delivery_code FROM store_categories WHERE slug=?').get(store.category);
      if (cat.requires_delivery_code) {
        if (o.delivery_code_locked) return reply.code(409).send({ error: 'locked_pending_admin' });
        if (b.delivery_code !== o.delivery_code) {
          const attempts = o.bad_delivery_code_attempts + 1;
          const locked = attempts >= MAX_DELIVERY_CODE_ATTEMPTS ? 1 : 0;
          db.prepare('UPDATE orders SET bad_delivery_code_attempts=?, delivery_code_locked=? WHERE id=?').run(attempts, locked, o.id);
          return reply.code(409).send({ error: 'bad_delivery_code', attempts_remaining: Math.max(0, MAX_DELIVERY_CODE_ATTEMPTS - attempts), locked: Boolean(locked) });
        }
      }
    }
    if (b.status === 'delivery_failed') {
      if (!b.reason) return reply.code(400).send({ error: 'reason_required' });
      db.prepare('UPDATE orders SET failure_reason=? WHERE id=?').run(b.reason, o.id);
    }

    logEvent(o.id, b.status, req.user.id);
    if (b.status === 'delivered' && o.payment_method === 'cash') {
      db.prepare("UPDATE orders SET payment_status='paid' WHERE id=?").run(o.id);
      // Courier cash ledger: only when a courier actually holds the cash. An
      // admin can force-deliver an order that was never claimed by a courier
      // (courier_id still NULL) — there is no one to log a ledger entry
      // against in that case, so we skip it rather than invent a holder.
      // order_id is UNIQUE, and `delivered` is a terminal status with no
      // outgoing transitions (domain.js TRANSITIONS), so INSERT OR IGNORE is
      // just defense in depth, not the only thing preventing a duplicate row.
      if (o.courier_id != null) {
        db.prepare('INSERT OR IGNORE INTO courier_cash (order_id, amount_cents) VALUES (?,?)').run(o.id, o.total_cents);
      }
    }
    // Wave 3 #2: stamp card progress. Independent of payment method, and of
    // who performed the transition (courier or admin) — any arrival at
    // 'delivered' counts. Only stores that opted in (stamp_goal set) track it.
    if (b.status === 'delivered') {
      const storeGoal = db.prepare('SELECT stamp_goal FROM stores WHERE id=?').get(o.store_id);
      if (storeGoal?.stamp_goal != null) {
        db.prepare(`INSERT INTO stamps (customer_id,store_id,count,updated_at) VALUES (?,?,1,datetime('now'))
          ON CONFLICT(customer_id,store_id) DO UPDATE SET count = count + 1, updated_at = datetime('now')`)
          .run(o.customer_id, o.store_id);
      }
    }
    return { order: orderView(db.prepare('SELECT * FROM orders WHERE id=?').get(o.id), req) };
  });

  // ---------- per-line substitution (Wave 2 #1) ----------
  // Only while the merchant is actively picking the order; once it's ready/picked
  // up there's nothing left to substitute, and before accepted the merchant hasn't started.
  const SUBSTITUTABLE_ORDER_STATUSES = ['accepted', 'preparing'];
  const proposeSubstitutionSchema = z.object({ substitute_product_id: z.number().int() });
  app.post('/orders/:id/items/:itemId/propose-substitution', { preHandler: auth('merchant', 'admin') }, async (req, reply) => {
    const orderId = z.coerce.number().int().parse(req.params.id);
    const itemId = z.coerce.number().int().parse(req.params.itemId);
    const b = proposeSubstitutionSchema.parse(req.body);
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o || !ownsStore(req, o.store_id)) return reply.code(404).send({ error: 'not_found' });
    if (!o.allow_substitution) return reply.code(422).send({ error: 'substitution_not_allowed' });
    if (!SUBSTITUTABLE_ORDER_STATUSES.includes(o.status)) return reply.code(409).send({ error: 'invalid_order_status', status: o.status });
    const item = db.prepare('SELECT * FROM order_items WHERE id=? AND order_id=?').get(itemId, orderId);
    if (!item) return reply.code(404).send({ error: 'item_not_found' });
    if (item.substitution_state === 'accepted') return reply.code(409).send({ error: 'already_accepted' });
    if (b.substitute_product_id === item.product_id) return reply.code(422).send({ error: 'substitute_same_as_original' });
    // substitute must come from the same store — the merchant's own catalogue, never trusted from elsewhere
    const substitute = db.prepare('SELECT * FROM products WHERE id=? AND store_id=?').get(b.substitute_product_id, o.store_id);
    if (!substitute) return reply.code(422).send({ error: 'invalid_substitute_product' });
    if (!substitute.available) return reply.code(409).send({ error: 'substitute_unavailable' });
    if (!isValidQuantity(substitute.unit, item.quantity)) return reply.code(422).send({ error: 'invalid_quantity', unit: substitute.unit });
    // price delta is always computed server-side from the substitute's own price, never accepted from the client
    const priceDeltaCents = substitute.price_cents - item.unit_price_cents;
    db.prepare(`UPDATE order_items SET substitution_state='proposed', substitute_product_id=?, substitute_name=?, substitute_price_delta_cents=? WHERE id=?`)
      .run(substitute.id, substitute.name, priceDeltaCents, itemId);
    return { order: orderView(db.prepare('SELECT * FROM orders WHERE id=?').get(orderId), req) };
  });

  const substitutionResponseSchema = z.object({ decision: z.enum(['accept', 'reject']) });
  app.post('/orders/:id/items/:itemId/substitution-response', { preHandler: auth() }, async (req, reply) => {
    const orderId = z.coerce.number().int().parse(req.params.id);
    const itemId = z.coerce.number().int().parse(req.params.itemId);
    const b = substitutionResponseSchema.parse(req.body);
    const o = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
    if (!o) return reply.code(404).send({ error: 'not_found' });
    // only the customer who placed the order (or an admin) may decide; 404 to avoid leaking existence
    if (!(req.user.role === 'admin' || (req.user.role === 'customer' && req.user.id === o.customer_id))) return reply.code(404).send({ error: 'not_found' });
    const item = db.prepare('SELECT * FROM order_items WHERE id=? AND order_id=?').get(itemId, orderId);
    if (!item) return reply.code(404).send({ error: 'item_not_found' });
    if (item.substitution_state !== 'proposed') return reply.code(409).send({ error: 'no_pending_proposal' });

    if (b.decision === 'reject') {
      db.prepare("UPDATE order_items SET substitution_state='rejected' WHERE id=?").run(itemId);
      return { order: orderView(db.prepare('SELECT * FROM orders WHERE id=?').get(orderId), req) };
    }

    db.exec('BEGIN');
    try {
      // stock decremented only on accept, and only now (never at proposal time)
      const substitute = db.prepare('SELECT * FROM products WHERE id=?').get(item.substitute_product_id);
      if (substitute.stock_qty != null) {
        if (item.quantity > substitute.stock_qty) throw Object.assign(new Error('out_of_stock'), { code: 'out_of_stock' });
        db.prepare('UPDATE products SET stock_qty = stock_qty - ? WHERE id=?').run(item.quantity, substitute.id);
      }
      // the original line's stock was decremented at order placement; give it back now that it's no longer being fulfilled
      db.prepare('UPDATE products SET stock_qty = stock_qty + ? WHERE id=? AND stock_qty IS NOT NULL').run(item.quantity, item.product_id);
      db.prepare(`UPDATE order_items SET substitution_state='accepted', product_id=?, name=?, unit=?, unit_price_cents=?, options_snapshot=NULL WHERE id=?`)
        .run(substitute.id, substitute.name, substitute.unit, substitute.price_cents, itemId);
      // totals recomputed server-side atomically from the now-updated line prices; delivery fee is distance-based and unaffected
      const lines = db.prepare('SELECT unit_price_cents,quantity FROM order_items WHERE order_id=?').all(orderId);
      const subtotalCents = lines.reduce((s, l) => s + Math.round(l.unit_price_cents * l.quantity), 0);
      db.prepare("UPDATE orders SET subtotal_cents=?, total_cents=?, updated_at=datetime('now') WHERE id=?")
        .run(subtotalCents, subtotalCents + o.delivery_fee_cents, orderId);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      if (e.code === 'out_of_stock') return reply.code(409).send({ error: 'out_of_stock' });
      throw e;
    }
    return { order: orderView(db.prepare('SELECT * FROM orders WHERE id=?').get(orderId), req) };
  });

  // ---------- merchant orders inbox ----------
  app.get('/merchant/orders', { preHandler: auth('merchant', 'admin') }, async (req) => {
    const q = z.object({ status: z.string().optional() }).parse(req.query);
    let rows = req.user.role === 'admin'
      ? db.prepare('SELECT * FROM orders ORDER BY id DESC LIMIT 200').all()
      : db.prepare('SELECT * FROM orders WHERE store_id=? ORDER BY id DESC').all(req.user.store_id);
    if (q.status) rows = rows.filter((o) => o.status === q.status);
    return { orders: rows.map((o) => orderView(o, req)) };
  });

  // ---------- courier ----------
  app.post('/courier/state', { preHandler: auth('courier'), config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const b = z.object({ online: z.boolean(), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional() }).parse(req.body);
    db.prepare(`INSERT INTO courier_state (courier_id,online,lat,lng,updated_at) VALUES (?,?,?,?,datetime('now'))
      ON CONFLICT(courier_id) DO UPDATE SET online=excluded.online, lat=COALESCE(excluded.lat,lat), lng=COALESCE(excluded.lng,lng), updated_at=datetime('now')`)
      .run(req.user.id, b.online ? 1 : 0, b.lat ?? null, b.lng ?? null);
    return { ok: true };
  });
  app.get('/courier/available', { preHandler: auth('courier'), config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const s = db.prepare('SELECT * FROM courier_state WHERE courier_id=?').get(req.user.id);
    if (!s?.online) return { orders: [] };
    // load-aware dispatch (research/rewan.md #4): a courier already juggling
    // more than MAX_ACTIVE_ORDERS_PER_COURIER open orders doesn't get shown
    // new ones, so an idle courier gets first look instead.
    const activeOrderCount = db.prepare(
      "SELECT COUNT(*) AS n FROM orders WHERE courier_id=? AND status NOT IN ('delivered','delivery_failed','cancelled')",
    ).get(req.user.id).n;
    if (activeOrderCount > MAX_ACTIVE_ORDERS_PER_COURIER) return { orders: [], active_order_count: activeOrderCount };
    const rows = db.prepare("SELECT * FROM orders WHERE courier_id IS NULL AND status IN ('accepted','preparing','ready')").all();
    const out = rows.map((o) => {
      const store = db.prepare('SELECT name,address,lat,lng FROM stores WHERE id=?').get(o.store_id);
      const toStoreKm = s.lat != null ? haversineKm(s.lat, s.lng, store.lat, store.lng) : null;
      return { id: o.id, status: o.status, store, dest_line: o.dest_line, delivery_fee_cents: o.delivery_fee_cents, to_store_km: toStoreKm == null ? null : Math.round(toStoreKm * 10) / 10 };
    }).filter((o) => o.to_store_km == null || o.to_store_km <= 10)
      .sort((a, b) => (a.to_store_km ?? Infinity) - (b.to_store_km ?? Infinity));
    return { orders: out, active_order_count: activeOrderCount };
  });
  app.post('/courier/orders/:id/claim', { preHandler: auth('courier'), config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    const s = db.prepare('SELECT online FROM courier_state WHERE courier_id=?').get(req.user.id);
    if (!s?.online) return reply.code(409).send({ error: 'go_online_first' });
    // atomic claim: only one courier can win
    const r = db.prepare("UPDATE orders SET courier_id=?, updated_at=datetime('now') WHERE id=? AND courier_id IS NULL AND status IN ('accepted','preparing','ready')").run(req.user.id, id);
    if (r.changes === 0) return reply.code(409).send({ error: 'already_taken_or_unavailable' });
    return { order: orderView(db.prepare('SELECT * FROM orders WHERE id=?').get(id), req) };
  });
  app.post('/courier/location', { preHandler: auth('courier'), config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async (req) => {
    const b = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).parse(req.body);
    db.prepare(`INSERT INTO courier_state (courier_id,online,lat,lng,updated_at) VALUES (?,1,?,?,datetime('now'))
      ON CONFLICT(courier_id) DO UPDATE SET lat=excluded.lat,lng=excluded.lng,updated_at=datetime('now')`).run(req.user.id, b.lat, b.lng);
    return { ok: true };
  });
  // Courier's own outstanding cash-in-hand balance: unremitted cash collected
  // on this courier's own delivered orders. Scoped to req.user.id — a courier
  // can never see another courier's cash.
  app.get('/courier/cash', { preHandler: auth('courier') }, async (req) => {
    const entries = db.prepare(`SELECT cc.id, cc.order_id, cc.amount_cents, cc.collected_at
      FROM courier_cash cc JOIN orders o ON o.id = cc.order_id
      WHERE o.courier_id = ? AND cc.remitted_at IS NULL ORDER BY cc.collected_at`).all(req.user.id);
    return { outstanding_cents: entries.reduce((s, e) => s + e.amount_cents, 0), entries };
  });

  // ---------- admin ----------
  const storeCreateSchema = z.object({
    name: z.string().min(1).max(120), category: z.string(), mall_id: z.number().int().optional(),
    description: z.string().max(500).optional(), city_id: z.string().max(40).optional(),
    lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), address: z.string().min(3).max(200),
    phone: phoneSchema.optional(), min_order_cents: z.number().int().min(0).optional(), prep_minutes: z.number().int().min(0).max(180).optional(),
  });
  app.post('/admin/stores', { preHandler: auth('admin') }, async (req, reply) => {
    const b = storeCreateSchema.parse(req.body);
    const cat = db.prepare('SELECT * FROM store_categories WHERE slug=?').get(b.category);
    if (!cat) return reply.code(422).send({ error: 'unknown_category' });
    if (b.mall_id != null) {
      if (b.category === 'mall') return reply.code(422).send({ error: 'mall_cannot_be_nested' });
      const mallStore = db.prepare('SELECT category FROM stores WHERE id=?').get(b.mall_id);
      if (!mallStore || mallStore.category !== 'mall') return reply.code(422).send({ error: 'invalid_mall_id' });
    }
    if (!isInPalestine(b.lat, b.lng)) return reply.code(422).send({ error: 'address_outside_palestine' });
    const r = db.prepare(`INSERT INTO stores (name,category,mall_id,description,city_id,lat,lng,address,phone,min_order_cents,prep_minutes)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(b.name, b.category, b.mall_id ?? null, b.description ?? null, b.city_id ?? 'ramallah', b.lat, b.lng, b.address, b.phone ?? null, b.min_order_cents ?? 0, b.prep_minutes ?? cat.default_prep_minutes);
    return reply.code(201).send({ store: db.prepare('SELECT * FROM stores WHERE id=?').get(Number(r.lastInsertRowid)) });
  });
  // Trust badges are admin-settable only (never by the merchant themselves):
  // `verified` is an admin attestation, `price_match_pledge` is the merchant's
  // promise that in-app prices match in-store prices, recorded here only once
  // an admin has confirmed the merchant made that pledge.
  app.patch('/admin/stores/:id', { preHandler: auth('admin') }, async (req, reply) => {
    const id = z.coerce.number().int().parse(req.params.id);
    if (!db.prepare('SELECT 1 FROM stores WHERE id=?').get(id)) return reply.code(404).send({ error: 'not_found' });
    const b = z.object({ verified: z.boolean().optional(), price_match_pledge: z.boolean().optional() }).parse(req.body);
    const sets = [], vals = [];
    for (const [k, v] of Object.entries(b)) { sets.push(`${k}=?`); vals.push(v ? 1 : 0); }
    if (sets.length) { vals.push(id); db.prepare(`UPDATE stores SET ${sets.join(',')} WHERE id=?`).run(...vals); }
    return { store: db.prepare('SELECT * FROM stores WHERE id=?').get(id) };
  });
  const merchantCreateSchema = z.object({ email: z.string().email().max(120), password: z.string().min(8).max(100), name: z.string().min(1).max(80), phone: phoneSchema, store_id: z.number().int() });
  app.post('/admin/merchants', { preHandler: auth('admin') }, async (req, reply) => {
    const b = merchantCreateSchema.parse(req.body);
    const store = db.prepare('SELECT id FROM stores WHERE id=?').get(b.store_id);
    if (!store) return reply.code(422).send({ error: 'store_not_found' });
    const email = b.email.toLowerCase();
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) return reply.code(409).send({ error: 'email_taken' });
    const r = db.prepare('INSERT INTO users (email,password_hash,name,phone,role,store_id) VALUES (?,?,?,?,?,?)')
      .run(email, bcrypt.hashSync(b.password, 10), b.name, b.phone, 'merchant', b.store_id);
    return reply.code(201).send({ user: getUser(Number(r.lastInsertRowid)) });
  });
  // Unremitted courier cash, grouped per courier (one entry per
  // not-yet-handed-over cash order) so an admin can see at a glance who is
  // currently holding how much, and drill into the individual orders.
  app.get('/admin/courier-cash', { preHandler: auth('admin') }, async () => {
    const rows = db.prepare(`SELECT cc.id, cc.order_id, cc.amount_cents, cc.collected_at, o.courier_id, u.name, u.phone
      FROM courier_cash cc JOIN orders o ON o.id = cc.order_id JOIN users u ON u.id = o.courier_id
      WHERE cc.remitted_at IS NULL ORDER BY o.courier_id, cc.collected_at`).all();
    const byCourier = new Map();
    for (const r of rows) {
      if (!byCourier.has(r.courier_id)) byCourier.set(r.courier_id, { courier_id: r.courier_id, name: r.name, phone: r.phone, outstanding_cents: 0, entries: [] });
      const c = byCourier.get(r.courier_id);
      c.outstanding_cents += r.amount_cents;
      c.entries.push({ id: r.id, order_id: r.order_id, amount_cents: r.amount_cents, collected_at: r.collected_at });
    }
    return { couriers: [...byCourier.values()] };
  });
  // Marks a courier's outstanding cash as handed over. Defaults to the
  // courier's entire outstanding balance; `order_ids` lets an admin confirm
  // only part of it (e.g. the courier only brought some of what they owe).
  const remitSchema = z.object({ courier_id: z.number().int(), order_ids: z.array(z.number().int()).optional() });
  app.post('/admin/courier-cash/remit', { preHandler: auth('admin') }, async (req, reply) => {
    const b = remitSchema.parse(req.body);
    if (!db.prepare('SELECT 1 FROM users WHERE id=? AND role=?').get(b.courier_id, 'courier')) return reply.code(422).send({ error: 'courier_not_found' });
    const outstanding = db.prepare(`SELECT cc.id, cc.order_id, cc.amount_cents FROM courier_cash cc JOIN orders o ON o.id = cc.order_id
      WHERE o.courier_id = ? AND cc.remitted_at IS NULL`).all(b.courier_id);
    const toRemit = b.order_ids
      ? outstanding.filter((e) => b.order_ids.includes(e.order_id))
      : outstanding;
    if (b.order_ids) {
      // every requested order_id must actually be this courier's own outstanding cash
      const outstandingOrderIds = new Set(outstanding.map((e) => e.order_id));
      const unknown = b.order_ids.filter((id) => !outstandingOrderIds.has(id));
      if (unknown.length) return reply.code(422).send({ error: 'not_outstanding_for_courier', order_ids: unknown });
    }
    if (!toRemit.length) return { remitted_count: 0, remitted_cents: 0 };
    const ids = toRemit.map((e) => e.id);
    db.prepare(`UPDATE courier_cash SET remitted_at=datetime('now'), remitted_by_admin=? WHERE id IN (${ids.map(() => '?').join(',')})`)
      .run(req.user.id, ...ids);
    return { remitted_count: toRemit.length, remitted_cents: toRemit.reduce((s, e) => s + e.amount_cents, 0) };
  });
  app.get('/admin/stats', { preHandler: auth('admin') }, async () => ({
    orders: db.prepare('SELECT status, COUNT(*) AS n FROM orders GROUP BY status').all(),
    revenue_cents: db.prepare("SELECT COALESCE(SUM(total_cents),0) AS s FROM orders WHERE status='delivered'").get().s,
    users: db.prepare('SELECT role, COUNT(*) AS n FROM users GROUP BY role').all(),
    by_category: db.prepare(`SELECT s.category AS category, COUNT(o.id) AS orders, COALESCE(SUM(CASE WHEN o.status='delivered' THEN o.total_cents ELSE 0 END),0) AS revenue_cents
      FROM stores s LEFT JOIN orders o ON o.store_id = s.id GROUP BY s.category`).all(),
  }));
  app.get('/health', async () => ({ ok: true }));
  return app;
}
