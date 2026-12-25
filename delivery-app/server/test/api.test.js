import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { buildApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { seed, seedDemoUsers } from '../src/seed.js';
import { deliveryFeeCents, haversineKm, canTransition, isValidQuantity, isLocationStale, MAX_ACTIVE_ORDERS_PER_COURIER, routeMidpoint, matchRoadReport } from '../src/domain.js';

async function setup() {
  const db = openDb(':memory:'); seed(db); seedDemoUsers(db, 'password-123');
  const app = await buildApp({ db, jwtSecret: 't' });
  const call = async (method, url, { token, body } = {}) => {
    const res = await app.inject({ method, url, payload: body, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
  };
  const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: 'password-123' } })).body.token;
  const store = (name) => db.prepare('SELECT * FROM stores WHERE name=?').get(name);
  const product = (storeName, productName) => db.prepare('SELECT * FROM products WHERE store_id=? AND name=?').get(store(storeName).id, productName);
  return { app, db, call, login, store, product };
}

// Right next to فلافل الحارة (Ramallah) so these orders stay within MAX_DELIVERY_KM.
const near = { line: 'شارع الإرسال، رام الله', lat: 31.9040, lng: 35.2036 };
const restaurantOrder = ({ db, store, product }, extra = {}) => ({
  store_id: store('فلافل الحارة').id,
  items: [{ product_id: product('فلافل الحارة', 'فلافل سندوتش').id, quantity: 3 }],
  address: near, payment_method: 'cash', ...extra,
});

test('domain: fee (ILS), distance, transition rules and quantity validation', () => {
  assert.equal(deliveryFeeCents(0), 500); // 5 ₪ base
  assert.equal(deliveryFeeCents(2), 800); // 5 + 2*1.5 = 8 ₪
  assert.ok(haversineKm(31.9038, 35.2034, 31.9040, 35.2036) < 1);
  assert.equal(canTransition('placed', 'accepted', 'merchant'), true);
  assert.equal(canTransition('placed', 'accepted', 'customer'), false);
  assert.equal(canTransition('delivered', 'cancelled', 'admin'), false);
  assert.equal(canTransition('picked_up', 'delivery_failed', 'courier'), true);
  assert.equal(isValidQuantity('piece', 2), true);
  assert.equal(isValidQuantity('piece', 1.5), false);
  assert.equal(isValidQuantity('kg', 1.5), true);
  assert.equal(isValidQuantity('kg', 1.3), false);
  assert.equal(isValidQuantity('kg', -1), false);
});

test('domain: courier location staleness threshold (2 minutes)', () => {
  const now = Date.UTC(2026, 0, 1, 12, 0, 0);
  const fmt = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  assert.equal(isLocationStale(fmt(now - 30 * 1000), now), false); // 30s old: fresh
  assert.equal(isLocationStale(fmt(now - 119 * 1000), now), false); // just under 2 min
  assert.equal(isLocationStale(fmt(now - 121 * 1000), now), true); // just over 2 min
  assert.equal(isLocationStale(fmt(now - 5 * 60 * 1000), now), true); // 5 min old: stale
  assert.equal(isLocationStale(null, now), true); // no location ever reported: treat as stale
});

test('register, login, duplicate email, weak password, no self-service merchant/admin', async () => {
  const ctx = await setup(); const { call } = ctx;
  const r = await call('POST', '/auth/register', { body: { email: 'a@b.co', password: 'longenough1', name: 'A', phone: '+970599000111' } });
  assert.equal(r.status, 201); assert.equal(r.body.user.role, 'customer');
  assert.equal((await call('POST', '/auth/register', { body: { email: 'A@B.co', password: 'longenough1', name: 'A', phone: '+970599000222' } })).status, 409);
  assert.equal((await call('POST', '/auth/register', { body: { email: 'c@d.co', password: 'short', name: 'A', phone: '+970599000333' } })).status, 400);
  const merchant = await call('POST', '/auth/register', { body: { email: 'x@y.co', password: 'longenough1', name: 'X', phone: '+970599000444', role: 'merchant' } });
  assert.equal(merchant.status, 400);
  const admin = await call('POST', '/auth/register', { body: { email: 'z@y.co', password: 'longenough1', name: 'Z', phone: '+970599000555', role: 'admin' } });
  assert.equal(admin.status, 400);
});

test('GET /categories lists all v2 categories with business rules', async () => {
  const { call } = await setup();
  const r = await call('GET', '/categories');
  assert.equal(r.status, 200);
  const slugs = r.body.categories.map((c) => c.slug);
  for (const s of ['restaurant', 'grocery', 'pharmacy', 'mall', 'electronics', 'mobile_shop', 'bakery', 'butcher', 'greengrocer', 'flowers_gifts', 'other']) {
    assert.ok(slugs.includes(s), `missing category ${s}`);
  }
  const pharmacy = r.body.categories.find((c) => c.slug === 'pharmacy');
  assert.equal(pharmacy.requires_delivery_code, 1);
  const electronics = r.body.categories.find((c) => c.slug === 'electronics');
  assert.equal(electronics.cod_limit_cents, 150000);
  const grocery = r.body.categories.find((c) => c.slug === 'grocery');
  assert.equal(grocery.allows_substitution, 1);
});

test('GET /stores: sorted by distance, hides mall children unless mall_id given, filters by category', async () => {
  const { call, store } = await setup();
  const r = await call('GET', '/stores?lat=31.9038&lng=35.2034');
  assert.equal(r.status, 200);
  assert.equal(r.body.stores[0].name, 'فلافل الحارة');
  assert.ok(!r.body.stores.some((s) => s.name === 'ملابس المول')); // mall child hidden by default
  const mall = store('مول رام الله');
  const children = await call('GET', `/stores?mall_id=${mall.id}`);
  assert.equal(children.body.stores.length, 3);
  const groceries = await call('GET', '/stores?category=grocery');
  assert.ok(groceries.body.stores.every((s) => s.category === 'grocery'));
  assert.ok(groceries.body.stores.length >= 2);
});

test('GET /stores/:id groups products and lists mall children', async () => {
  const { call, store } = await setup();
  const r = await call('GET', `/stores/${store('فلافل الحارة').id}`);
  assert.equal(r.status, 200);
  assert.ok(r.body.products.length > 0);
  assert.deepEqual(r.body.children, []);
  assert.equal(r.body.store.category_info.slug, 'restaurant'); // mobile needs this for substitution/cod_limit/age_restricted without a second request
  const mallR = await call('GET', `/stores/${store('مول رام الله').id}`);
  assert.equal(mallR.body.children.length, 3);
  assert.equal(mallR.body.products.length, 0);
  const phoneR = await call('GET', `/stores/${store('موبايل زون').id}`);
  const iphone = phoneR.body.products.find((p) => p.name === 'آيفون 13');
  assert.equal(iphone.options.length, 2);
  assert.equal(iphone.options[0].choices.length > 0, true);
});

test('GET /search matches stores and products', async () => {
  const { call } = await setup();
  const r = await call('GET', '/search?q=فلافل');
  assert.ok(r.body.stores.some((s) => s.name.includes('فلافل')));
  const p = await call('GET', '/search?q=آيفون');
  assert.ok(p.body.products.some((x) => x.name.includes('آيفون') && x.store_name === 'موبايل زون'));
});

test('order placement: restaurant, server-side pricing, auth required', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  assert.equal((await call('POST', '/orders', { body: restaurantOrder(ctx) })).status, 401);
  const t = await login('customer@demo.local');
  const r = await call('POST', '/orders', { token: t, body: restaurantOrder(ctx) });
  assert.equal(r.status, 201);
  assert.equal(r.body.order.subtotal_cents, 1800); // 3 * 600 agorot, server price ignores any client tampering
  assert.equal(r.body.order.total_cents, 1800 + r.body.order.delivery_fee_cents);
  assert.equal(r.body.order.delivery_code, null); // restaurant category does not require a delivery code, so none is generated
});

test('rejects below-minimum, outside-Palestine, out-of-range, invalid item, closed store, ordering from a mall', async () => {
  const ctx = await setup(); const { call, login, db, store, product } = ctx;
  const t = await login('customer@demo.local');
  assert.equal((await call('POST', '/orders', { token: t, body: restaurantOrder(ctx, { items: [{ product_id: product('فلافل الحارة', 'فلافل سندوتش').id, quantity: 1 }] }) })).body.error, 'below_minimum_order');
  assert.equal((await call('POST', '/orders', { token: t, body: restaurantOrder(ctx, { address: { line: 'Madrid', lat: 40.4168, lng: -3.7038 } }) })).body.error, 'address_outside_palestine');
  assert.equal((await call('POST', '/orders', { token: t, body: restaurantOrder(ctx, { address: { line: 'الخليل', lat: 31.5326, lng: 35.0998 } }) })).body.error, 'out_of_delivery_range');
  assert.equal((await call('POST', '/orders', { token: t, body: restaurantOrder(ctx, { items: [{ product_id: product('بيتزا البيرة', 'بيتزا مارجريتا').id, quantity: 1 }] }) })).body.error, 'invalid_item');
  db.prepare('UPDATE stores SET is_open=0 WHERE id=?').run(store('فلافل الحارة').id);
  assert.equal((await call('POST', '/orders', { token: t, body: restaurantOrder(ctx) })).body.error, 'store_closed');
  const mallOrder = { store_id: store('مول رام الله').id, items: [{ product_id: product('ملابس المول', 'قميص رجالي قطن').id, quantity: 1 }], address: near, payment_method: 'cash' };
  assert.equal((await call('POST', '/orders', { token: t, body: mallOrder })).body.error, 'cannot_order_from_mall');
});

test('grocery: fractional kg quantity, invalid quantity step, out-of-stock with atomic decrement', async () => {
  const ctx = await setup(); const { call, login, db, store, product } = ctx;
  const t = await login('customer@demo.local');
  const rice = product('بقالة الأمل', 'أرز بسمتي');
  const okOrder = { store_id: store('بقالة الأمل').id, items: [{ product_id: rice.id, quantity: 1.5 }], address: near, payment_method: 'cash' };
  const r = await call('POST', '/orders', { token: t, body: okOrder });
  assert.equal(r.status, 201);
  assert.equal(r.body.order.subtotal_cents, Math.round(rice.price_cents * 1.5));
  const afterStock = db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty;
  assert.equal(afterStock, rice.stock_qty - 1.5);

  const badStep = { ...okOrder, items: [{ product_id: rice.id, quantity: 1.3 }] };
  assert.equal((await call('POST', '/orders', { token: t, body: badStep })).body.error, 'invalid_quantity');

  const tooMuch = { ...okOrder, items: [{ product_id: rice.id, quantity: rice.stock_qty + 1 }] };
  const oos = await call('POST', '/orders', { token: t, body: tooMuch });
  assert.equal(oos.status, 409); assert.equal(oos.body.error, 'out_of_stock');
  // stock unchanged after the rejected order (decrement only happens inside the same committed transaction)
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty, afterStock);
});

test('inventory race: two concurrent orders for the last unit of stock — only one wins, stock never goes negative', async () => {
  const ctx = await setup(); const { call, login, db, store, product } = ctx;
  const t = await login('customer@demo.local');
  const rice = product('بقالة الأمل', 'أرز بسمتي');
  db.prepare('UPDATE products SET stock_qty=1 WHERE id=?').run(rice.id);
  const order = { store_id: store('بقالة الأمل').id, items: [{ product_id: rice.id, quantity: 1 }], address: near, payment_method: 'cash' };
  // Both requests pass the initial stock_qty read before either reaches the
  // BEGIN/COMMIT transaction that re-checks and decrements; the atomic
  // transaction (no awaits inside it, synchronous DatabaseSync) must still
  // let only one of the two actually win.
  const [a, b] = await Promise.all([
    call('POST', '/orders', { token: t, body: order }),
    call('POST', '/orders', { token: t, body: order }),
  ]);
  const statuses = [a.status, b.status].sort();
  assert.deepEqual(statuses, [201, 409]);
  const loser = a.status === 409 ? a : b;
  assert.equal(loser.body.error, 'out_of_stock');
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty, 0);
});

test('pharmacy: prescription-only item blocked, OTC item orderable, delivery_code issued only to the customer', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const t = await login('customer@demo.local');
  const rx = product('صيدلية الشفاء', 'أموكسيسيلين 500مغ');
  const rxOrder = { store_id: store('صيدلية الشفاء').id, items: [{ product_id: rx.id, quantity: 1 }], address: near, payment_method: 'cash' };
  const blocked = await call('POST', '/orders', { token: t, body: rxOrder });
  assert.equal(blocked.status, 422); assert.equal(blocked.body.error, 'prescription_required');

  const otc = product('صيدلية الشفاء', 'باراسيتامول 500مغ');
  const otcOrder = { store_id: store('صيدلية الشفاء').id, items: [{ product_id: otc.id, quantity: 2 }], address: near, payment_method: 'cash' };
  const placed = await call('POST', '/orders', { token: t, body: otcOrder });
  assert.equal(placed.status, 201);
  assert.match(placed.body.order.delivery_code, /^\d{4}$/);

  const merchantT = await login('pharmacy1@demo.local');
  const asMerchant = await call('GET', `/orders/${placed.body.order.id}`, { token: merchantT });
  assert.equal(asMerchant.body.order.delivery_code, undefined); // never shown to merchant
});

test('electronics/mobile_shop: cash-on-delivery limit refuses large orders (card is off, so this applies online regardless of method)', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const t = await login('customer@demo.local');
  const tv = product('إلكترو بلس', 'تلفزيون سامسونج 55 بوصة'); // 320000 agorot > 150000 limit
  const order = { store_id: store('إلكترو بلس').id, items: [{ product_id: tv.id, quantity: 1 }], address: near, payment_method: 'cash' };
  const r = await call('POST', '/orders', { token: t, body: order });
  assert.equal(r.status, 422); assert.equal(r.body.error, 'cod_limit_exceeded');
});

test('age-restricted product requires confirm_age', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const t = await login('customer@demo.local');
  const knife = product('بقالة الأمل', 'سكين مطبخ احترافي');
  const order = { store_id: store('بقالة الأمل').id, items: [{ product_id: knife.id, quantity: 1 }], address: near, payment_method: 'cash' };
  assert.equal((await call('POST', '/orders', { token: t, body: order })).body.error, 'age_confirmation_required');
  const confirmed = await call('POST', '/orders', { token: t, body: { ...order, confirm_age: true } });
  assert.equal(confirmed.status, 201);
});

test('substitution flag is only honored for categories that allow it', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const t = await login('customer@demo.local');
  const rice = product('بقالة الأمل', 'أرز بسمتي');
  const groceryOrder = { store_id: store('بقالة الأمل').id, items: [{ product_id: rice.id, quantity: 1 }], address: near, payment_method: 'cash', allow_substitution: true };
  const g = await call('POST', '/orders', { token: t, body: groceryOrder });
  assert.equal(g.body.order.allow_substitution, 1);

  const pizza = product('بيتزا البيرة', 'بيتزا مارجريتا');
  const restOrder = { store_id: store('بيتزا البيرة').id, items: [{ product_id: pizza.id, quantity: 1 }], address: near, payment_method: 'cash', allow_substitution: true };
  const r = await call('POST', '/orders', { token: t, body: restOrder });
  assert.equal(r.body.order.allow_substitution, 0); // restaurant category does not allow substitution
});

test('product options: price deltas applied, invalid/missing choices rejected', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const t = await login('customer@demo.local');
  const { db } = ctx;
  // use the phone case (cheap accessory with a colour option), not the iPhone
  // itself: the iPhone's price alone already exceeds mobile_shop's cod_limit_cents.
  const phoneCase = product('موبايل زون', 'غطاء حماية سيليكون');
  const colorOpt = db.prepare('SELECT * FROM product_options WHERE product_id=? AND name=?').get(phoneCase.id, 'اللون');
  const clear = db.prepare('SELECT * FROM product_option_choices WHERE option_id=? AND label=?').get(colorOpt.id, 'شفاف');

  const withOptions = { store_id: store('موبايل زون').id, items: [{ product_id: phoneCase.id, quantity: 1, options: [clear.id] }], address: near, payment_method: 'cash' };
  const r = await call('POST', '/orders', { token: t, body: withOptions });
  assert.equal(r.status, 201);
  assert.equal(r.body.order.subtotal_cents, phoneCase.price_cents + clear.price_delta_cents);
  assert.equal(r.body.order.items[0].options_snapshot.length, 1);

  const missingRequired = { store_id: store('موبايل زون').id, items: [{ product_id: phoneCase.id, quantity: 1, options: [] }], address: near, payment_method: 'cash' };
  assert.equal((await call('POST', '/orders', { token: t, body: missingRequired })).body.error, 'invalid_options');

  const foreignChoice = { store_id: store('موبايل زون').id, items: [{ product_id: phoneCase.id, quantity: 1, options: [999999] }], address: near, payment_method: 'cash' };
  assert.equal((await call('POST', '/orders', { token: t, body: foreignChoice })).status, 422);
});

test('electronics/mobile_shop: an expensive single item (e.g. a phone) alone can exceed the cod limit', async () => {
  const ctx = await setup(); const { call, login, store, product, db } = ctx;
  const t = await login('customer@demo.local');
  const phone = product('موبايل زون', 'آيفون 13');
  const colorOpt = db.prepare('SELECT * FROM product_options WHERE product_id=? AND name=?').get(phone.id, 'اللون');
  const storageOpt = db.prepare('SELECT * FROM product_options WHERE product_id=? AND name=?').get(phone.id, 'سعة التخزين');
  const black = db.prepare('SELECT * FROM product_option_choices WHERE option_id=? AND label=?').get(colorOpt.id, 'أسود');
  const small = db.prepare('SELECT * FROM product_option_choices WHERE option_id=? AND label=?').get(storageOpt.id, '128GB');
  const r = await call('POST', '/orders', { token: t, body: { store_id: store('موبايل زون').id, items: [{ product_id: phone.id, quantity: 1, options: [black.id, small.id] }], address: near, payment_method: 'cash' } });
  assert.equal(r.status, 422);
  assert.equal(r.body.error, 'cod_limit_exceeded');
});

test('card payments are disabled by default (cash on delivery only)', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const t = await login('customer@demo.local');
  const r = await call('POST', '/orders', { token: t, body: restaurantOrder(ctx, { payment_method: 'card', card_token: 'tok_ok' }) });
  assert.equal(r.status, 402);
  assert.equal(r.body.error, 'payment_failed');
  assert.equal(r.body.reason, 'card_payments_disabled');
});

test('full lifecycle (no delivery code category): place -> accept -> prepare -> ready -> claim -> pickup -> deliver', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const placed = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  const id = placed.body.order.id;
  assert.equal((await call('POST', `/orders/${id}/status`, { token: c, body: { status: 'accepted' } })).status, 409); // customer cannot accept
  for (const s of ['accepted', 'preparing', 'ready']) assert.equal((await call('POST', `/orders/${id}/status`, { token: m, body: { status: s } })).status, 200);
  assert.equal((await call('POST', `/courier/orders/${id}/claim`, { token: k })).body.error, 'go_online_first');
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });
  assert.equal((await call('GET', '/courier/available', { token: k })).body.orders.length, 1);
  assert.equal((await call('POST', `/courier/orders/${id}/claim`, { token: k })).status, 200);
  assert.equal((await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'picked_up' } })).status, 200);
  await call('POST', '/courier/location', { token: k, body: { lat: 31.905, lng: 35.204 } });
  const tracked = await call('GET', `/orders/${id}`, { token: c });
  assert.equal(tracked.body.order.courier.location.lat, 31.905);
  const done = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivered' } }); // no delivery_code needed for restaurant category
  assert.equal(done.status, 200);
  assert.equal(done.body.order.payment_status, 'paid'); // cash collected
  assert.deepEqual(done.body.order.events.map((e) => e.status), ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered']);
  assert.equal((await call('POST', `/orders/${id}/status`, { token: c, body: { status: 'cancelled' } })).status, 409);
});

test('delivery-code categories: courier must supply the correct code; wrong codes count down to a lock', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('pharmacy1@demo.local'), await login('courier@demo.local')];
  const otc = product('صيدلية الشفاء', 'باراسيتامول 500مغ');
  const placed = await call('POST', '/orders', { token: c, body: { store_id: store('صيدلية الشفاء').id, items: [{ product_id: otc.id, quantity: 1 }], address: near, payment_method: 'cash' } });
  const code = placed.body.order.delivery_code;
  const id = placed.body.order.id;
  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${id}/status`, { token: m, body: { status: s } });
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.907, lng: 35.208 } });
  await call('POST', `/courier/orders/${id}/claim`, { token: k });
  await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'picked_up' } });

  const wrong = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivered', delivery_code: '0000' } });
  assert.equal(wrong.status, 409); assert.equal(wrong.body.error, 'bad_delivery_code'); assert.equal(wrong.body.attempts_remaining, 4);

  const right = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivered', delivery_code: code } });
  assert.equal(right.status, 200);
});

test('delivery-code lockout after too many wrong attempts blocks the courier until an admin resolves it', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('pharmacy1@demo.local'), await login('courier@demo.local')];
  const otc = product('صيدلية الشفاء', 'باراسيتامول 500مغ');
  const placed = await call('POST', '/orders', { token: c, body: { store_id: store('صيدلية الشفاء').id, items: [{ product_id: otc.id, quantity: 1 }], address: near, payment_method: 'cash' } });
  const id = placed.body.order.id;
  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${id}/status`, { token: m, body: { status: s } });
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.907, lng: 35.208 } });
  await call('POST', `/courier/orders/${id}/claim`, { token: k });
  await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'picked_up' } });

  let last;
  for (let i = 0; i < 5; i++) last = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivered', delivery_code: 'wrong' } });
  assert.equal(last.body.locked, true);
  const lockedOut = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivered', delivery_code: 'wrong' } });
  assert.equal(lockedOut.body.error, 'locked_pending_admin');

  // merchant/admin views must be able to see that the order is locked, so someone knows to resolve it
  const asMerchant = await call('GET', `/orders/${id}`, { token: m });
  assert.equal(asMerchant.body.order.delivery_code_locked, true);
  assert.equal(asMerchant.body.order.delivery_code, undefined); // the code itself still never leaves the customer view

  const a = await login('admin@demo.local');
  const unlock = await call('POST', `/orders/${id}/status`, { token: a, body: { status: 'delivered' } });
  assert.equal(unlock.status, 200); // admin bypasses the code check and resolves the lock
});

test('courier can report a failed delivery; no automatic restock', async () => {
  const ctx = await setup(); const { call, login, store, product, db } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('grocery1@demo.local'), await login('courier@demo.local')];
  const rice = product('بقالة الأمل', 'أرز بسمتي');
  const placed = await call('POST', '/orders', { token: c, body: { store_id: store('بقالة الأمل').id, items: [{ product_id: rice.id, quantity: 2 }], address: near, payment_method: 'cash' } });
  const id = placed.body.order.id;
  const stockAfterOrder = db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty;
  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${id}/status`, { token: m, body: { status: s } });
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.901, lng: 35.205 } });
  await call('POST', `/courier/orders/${id}/claim`, { token: k });
  await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'picked_up' } });
  const missingReason = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivery_failed' } });
  assert.equal(missingReason.status, 400);
  const failed = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivery_failed', reason: 'لم يرد الزبون على الهاتف' } });
  assert.equal(failed.status, 200);
  assert.equal(failed.body.order.status, 'delivery_failed');
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty, stockAfterOrder); // not restocked
});

test('merchant product management: create, patch, soft-delete when referenced, hard-delete otherwise; isolation across stores', async () => {
  const ctx = await setup(); const { call, login, store, product } = ctx;
  const m1 = await login('restaurant1@demo.local');
  const falafelId = store('فلافل الحارة').id;
  const created = await call('POST', `/stores/${falafelId}/products`, { token: m1, body: { category: 'أطباق', name: 'صحن حمص إضافي', price_cents: 1000 } });
  assert.equal(created.status, 201);
  const productId = created.body.product.id;

  const patched = await call('PATCH', `/products/${productId}`, { token: m1, body: { price_cents: 1100, available: false } });
  assert.equal(patched.status, 200);
  assert.equal(patched.body.product.price_cents, 1100);
  assert.equal(patched.body.product.available, 0);

  // cannot manage another merchant's store
  const otherStoreId = store('بيتزا البيرة').id;
  assert.equal((await call('PATCH', `/stores/${otherStoreId}`, { token: m1, body: { is_open: false } })).status, 403);
  assert.equal((await call('POST', `/stores/${otherStoreId}/products`, { token: m1, body: { category: 'x', name: 'y', price_cents: 100 } })).status, 403);

  // never referenced by an order -> hard delete
  const hardDeleted = await call('DELETE', `/products/${productId}`, { token: m1 });
  assert.equal(hardDeleted.status, 200);
  assert.equal(hardDeleted.body.ok, true);

  // referenced by an order -> soft delete (available=0), row kept
  const t = await login('customer@demo.local');
  const sandwich = product('فلافل الحارة', 'فلافل سندوتش');
  await call('POST', '/orders', { token: t, body: restaurantOrder(ctx) });
  const softDeleted = await call('DELETE', `/products/${sandwich.id}`, { token: m1 });
  assert.equal(softDeleted.status, 200);
  assert.equal(softDeleted.body.soft_deleted, true);
  assert.equal(softDeleted.body.product.available, 0);
});

test('bulk product import: up to 500, all-or-nothing on validation failure', async () => {
  const ctx = await setup(); const { call, login, store, db } = ctx;
  const m = await login('grocery1@demo.local');
  const before = db.prepare('SELECT COUNT(*) AS n FROM products WHERE store_id=?').get(store('بقالة الأمل').id).n;
  const goodBatch = { products: Array.from({ length: 10 }, (_, i) => ({ category: 'استيراد', name: `منتج ${i}`, price_cents: 500 + i })) };
  const ok = await call('POST', '/merchant/products/bulk', { token: m, body: goodBatch });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.created, 10);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products WHERE store_id=?').get(store('بقالة الأمل').id).n, before + 10);

  const badBatch = { products: [{ category: 'استيراد', name: 'جيد', price_cents: 500 }, { category: 'استيراد', name: 'سيء', price_cents: -5 }] };
  const bad = await call('POST', '/merchant/products/bulk', { token: m, body: badBatch });
  assert.equal(bad.status, 400); // zod validation fails before any insert happens
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM products WHERE store_id=?').get(store('بقالة الأمل').id).n, before + 10); // unchanged
});

test('GET /merchant/orders filters by status, is isolated per store, and includes customer contact for the call button', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const [c, m] = [await login('customer@demo.local'), await login('restaurant1@demo.local')];
  await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  const inbox = await call('GET', '/merchant/orders', { token: m });
  assert.ok(inbox.body.orders.length >= 1);
  const placed = inbox.body.orders.find((o) => o.status === 'placed');
  assert.ok(placed.customer?.name, 'merchant view must include the customer name/phone (mobile "call customer" button)');
  assert.ok(placed.customer?.phone);
  const filtered = await call('GET', '/merchant/orders?status=placed', { token: m });
  assert.ok(filtered.body.orders.every((o) => o.status === 'placed'));
});

test('admin: create store and merchant account; stats break down by category', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const a = await login('admin@demo.local');
  const newStore = await call('POST', '/admin/stores', { token: a, body: { name: 'خضار الوادي', category: 'greengrocer', lat: 31.90, lng: 35.20, address: 'رام الله' } });
  assert.equal(newStore.status, 201);
  const storeId = newStore.body.store.id;
  const newMerchant = await call('POST', '/admin/merchants', { token: a, body: { email: 'veg1@demo.local', password: 'longenough1', name: 'طاقم الخضار', phone: '+970599777111', store_id: storeId } });
  assert.equal(newMerchant.status, 201);
  assert.equal(newMerchant.body.user.role, 'merchant');
  assert.equal(newMerchant.body.user.store_id, storeId);

  const stats = await call('GET', '/admin/stats', { token: a });
  assert.equal(stats.status, 200);
  assert.ok(stats.body.by_category.some((r) => r.category === 'restaurant'));
});

test('admin: malls cannot be nested and mall_id must reference an actual mall', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const a = await login('admin@demo.local');
  const mall = store('مول رام الله');
  const regularStore = store('بقالة الأمل');
  const base = { name: 'فرع جديد', lat: 31.90, lng: 35.20, address: 'رام الله' };
  const nestedMall = await call('POST', '/admin/stores', { token: a, body: { ...base, category: 'mall', mall_id: mall.id } });
  assert.equal(nestedMall.body.error, 'mall_cannot_be_nested');
  const badParent = await call('POST', '/admin/stores', { token: a, body: { ...base, category: 'other', mall_id: regularStore.id } });
  assert.equal(badParent.body.error, 'invalid_mall_id');
  const ok = await call('POST', '/admin/stores', { token: a, body: { ...base, category: 'other', mall_id: mall.id } });
  assert.equal(ok.status, 201);
});

test('authorization isolation between customers, merchants and couriers', async () => {
  const ctx = await setup(); const { call, login, db } = ctx;
  db.prepare("INSERT INTO users (email,password_hash,name,phone,role) VALUES ('c2@demo.local',(SELECT password_hash FROM users WHERE id=1),'C2','+970599444555','customer')").run();
  const [c1, c2, m1, k] = [await login('customer@demo.local'), await login('c2@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const id = (await call('POST', '/orders', { token: c1, body: restaurantOrder(ctx) })).body.order.id;
  assert.equal((await call('GET', `/orders/${id}`, { token: c2 })).status, 404);
  assert.equal((await call('GET', `/orders/${id}`, { token: k })).status, 404);
  assert.equal((await call('GET', '/orders', { token: c2 })).body.orders.length, 0);
  assert.equal((await call('GET', '/admin/stats', { token: c1 })).status, 403);
});

test('store trust badges (verified, price_match_pledge): off by default, admin-settable only, exposed in /stores and /stores/:id', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const falafelId = store('فلافل الحارة').id;

  const before = await call('GET', '/stores');
  const falafelBefore = before.body.stores.find((s) => s.id === falafelId);
  assert.equal(falafelBefore.verified, 0);
  assert.equal(falafelBefore.price_match_pledge, 0);

  // the merchant can patch their own store, but the badge fields are not part
  // of that schema, so they are silently ignored rather than applied
  const m = await login('restaurant1@demo.local');
  const merchantAttempt = await call('PATCH', `/stores/${falafelId}`, { token: m, body: { verified: true, price_match_pledge: true, is_open: true } });
  assert.equal(merchantAttempt.status, 200);
  assert.equal(merchantAttempt.body.store.verified, 0);
  assert.equal(merchantAttempt.body.store.price_match_pledge, 0);

  // the admin-only endpoint itself rejects a merchant
  assert.equal((await call('PATCH', `/admin/stores/${falafelId}`, { token: m, body: { verified: true } })).status, 403);
  assert.equal((await call('PATCH', `/admin/stores/${falafelId}`, { body: { verified: true } })).status, 401);

  const a = await login('admin@demo.local');
  const updated = await call('PATCH', `/admin/stores/${falafelId}`, { token: a, body: { verified: true, price_match_pledge: true } });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.store.verified, 1);
  assert.equal(updated.body.store.price_match_pledge, 1);

  const detail = await call('GET', `/stores/${falafelId}`);
  assert.equal(detail.body.store.verified, 1);
  assert.equal(detail.body.store.price_match_pledge, 1);
  const after = await call('GET', '/stores');
  const falafelAfter = after.body.stores.find((s) => s.id === falafelId);
  assert.equal(falafelAfter.verified, 1);
  assert.equal(falafelAfter.price_match_pledge, 1);

  assert.equal((await call('PATCH', '/admin/stores/999999', { token: a, body: { verified: true } })).status, 404);
});

test('GET /courier/available: sorted by distance to store, penalised (excluded) once a courier has more than one open order', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const [c, mFalafel, mPizza, k] = [
    await login('customer@demo.local'), await login('restaurant1@demo.local'),
    await login('grocery1@demo.local'), await login('courier@demo.local'),
  ];
  // two merchants are needed because /orders/:id/status requires the status
  // actor to own the order's store; بيتزا البيرة has no seeded merchant
  // account, so advance it as admin instead.
  const admin = await login('admin@demo.local');

  const falafel = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  const pizzaStore = store('بيتزا البيرة');
  const pizzaProduct = ctx.product('بيتزا البيرة', 'بيتزا مارجريتا');
  const pizza = await call('POST', '/orders', { token: c, body: { store_id: pizzaStore.id, items: [{ product_id: pizzaProduct.id, quantity: 1 }], address: near, payment_method: 'cash' } });
  const [falafelId, pizzaId] = [falafel.body.order.id, pizza.body.order.id];

  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${falafelId}/status`, { token: mFalafel, body: { status: s } });
  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${pizzaId}/status`, { token: admin, body: { status: s } });

  // courier is positioned exactly at فلافل الحارة, so that store must sort first
  const falafelStore = store('فلافل الحارة');
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: falafelStore.lat, lng: falafelStore.lng } });

  const list1 = await call('GET', '/courier/available', { token: k });
  assert.equal(list1.body.active_order_count, 0);
  assert.equal(list1.body.orders.length, 2);
  assert.equal(list1.body.orders[0].id, falafelId); // closest to the courier's current position
  assert.ok(list1.body.orders[0].to_store_km <= list1.body.orders[1].to_store_km);

  // claiming one order (1 active order, not > MAX_ACTIVE_ORDERS_PER_COURIER=1) still shows the other
  assert.equal(MAX_ACTIVE_ORDERS_PER_COURIER, 1);
  await call('POST', `/courier/orders/${falafelId}/claim`, { token: k });
  const list2 = await call('GET', '/courier/available', { token: k });
  assert.equal(list2.body.active_order_count, 1);
  assert.deepEqual(list2.body.orders.map((o) => o.id), [pizzaId]);

  // claiming the second order too (2 active orders, > 1) excludes any further listing
  await call('POST', `/courier/orders/${pizzaId}/claim`, { token: k });
  const list3 = await call('GET', '/courier/available', { token: k });
  assert.equal(list3.body.active_order_count, 2);
  assert.deepEqual(list3.body.orders, []);
});

test('courier location is flagged stale on the order view once updated_at is older than 2 minutes', async () => {
  const ctx = await setup(); const { call, login, db } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const placed = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  const id = placed.body.order.id;
  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${id}/status`, { token: m, body: { status: s } });
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });
  await call('POST', `/courier/orders/${id}/claim`, { token: k });
  await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'picked_up' } });
  await call('POST', '/courier/location', { token: k, body: { lat: 31.905, lng: 35.204 } });

  const fresh = await call('GET', `/orders/${id}`, { token: c });
  assert.equal(fresh.body.order.courier.location.stale, false);

  // simulate the courier's phone having gone silent (signal/battery loss) by
  // backdating the last report, without a 2-minute real sleep in the test
  const courierId = db.prepare("SELECT id FROM users WHERE email='courier@demo.local'").get().id;
  db.prepare("UPDATE courier_state SET updated_at = datetime('now', '-3 minutes') WHERE courier_id = ?").run(courierId);

  const tracked = await call('GET', `/orders/${id}`, { token: c });
  assert.equal(tracked.body.order.courier.location.stale, true);
  assert.equal(tracked.body.order.courier.location.lat, 31.905); // the last known point is still shown, just marked stale
});

test('db migration: idempotent ALTER adds dest_landmark/substitution columns to a pre-existing database that predates them', () => {
  const path = `/tmp/elak-migrate-test-${process.pid}-${Date.now()}.sqlite`;
  try {
    // simulate a database created before this wave: orders/order_items exist (with every
    // pre-existing column real rows would have) but lack the new ones added by this change
    const raw = new DatabaseSync(path);
    raw.exec(`
      CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, store_id INTEGER, courier_id INTEGER,
        status TEXT, payment_method TEXT, payment_status TEXT, subtotal_cents INTEGER, delivery_fee_cents INTEGER,
        total_cents INTEGER, dest_line TEXT, dest_lat REAL, dest_lng REAL, notes TEXT, allow_substitution INTEGER,
        substitution_notes TEXT, delivery_code TEXT, bad_delivery_code_attempts INTEGER, delivery_code_locked INTEGER,
        failure_reason TEXT, created_at TEXT, updated_at TEXT
      );
      CREATE TABLE order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, product_id INTEGER, name TEXT, unit TEXT,
        unit_price_cents INTEGER, quantity REAL, options_snapshot TEXT
      );
    `);
    raw.close();

    const db = openDb(path);
    const orderCols = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
    const itemCols = db.prepare('PRAGMA table_info(order_items)').all().map((c) => c.name);
    assert.ok(orderCols.includes('dest_landmark'));
    for (const c of ['substitution_state', 'substitute_product_id', 'substitute_name', 'substitute_price_delta_cents']) {
      assert.ok(itemCols.includes(c), `missing ${c}`);
    }
    db.close();
    // re-running the migration against an already-migrated database must not throw (ensureColumn must be idempotent)
    assert.doesNotThrow(() => openDb(path).close());
  } finally {
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(path + suffix, { force: true });
  }
});

test('db migration: idempotent ALTER adds stamp_goal/stamp_reward_cents (stores) and loyalty_discount_cents (orders) to a pre-existing database (Wave 3 #2)', () => {
  const path = `/tmp/elak-migrate-test-stamps-${process.pid}-${Date.now()}.sqlite`;
  try {
    // simulate a database created before this wave: stores/orders exist without the new columns
    const raw = new DatabaseSync(path);
    raw.exec(`
      CREATE TABLE stores (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, category TEXT, mall_id INTEGER, description TEXT,
        city_id TEXT, lat REAL, lng REAL, address TEXT, phone TEXT, opening_hours TEXT, min_order_cents INTEGER,
        prep_minutes INTEGER, is_open INTEGER, verified INTEGER, price_match_pledge INTEGER
      );
      CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT, customer_id INTEGER, store_id INTEGER, courier_id INTEGER,
        status TEXT, payment_method TEXT, payment_status TEXT, subtotal_cents INTEGER, delivery_fee_cents INTEGER,
        total_cents INTEGER, dest_line TEXT, dest_lat REAL, dest_lng REAL, notes TEXT, allow_substitution INTEGER,
        substitution_notes TEXT, delivery_code TEXT, bad_delivery_code_attempts INTEGER, delivery_code_locked INTEGER,
        failure_reason TEXT, created_at TEXT, updated_at TEXT
      );
      CREATE TABLE order_items (
        id INTEGER PRIMARY KEY AUTOINCREMENT, order_id INTEGER, product_id INTEGER, name TEXT, unit TEXT,
        unit_price_cents INTEGER, quantity REAL, options_snapshot TEXT
      );
    `);
    raw.close();

    const db = openDb(path);
    const storeCols = db.prepare('PRAGMA table_info(stores)').all().map((c) => c.name);
    const orderCols = db.prepare('PRAGMA table_info(orders)').all().map((c) => c.name);
    assert.ok(storeCols.includes('stamp_goal'));
    assert.ok(storeCols.includes('stamp_reward_cents'));
    assert.ok(orderCols.includes('loyalty_discount_cents'));
    // new tables (road_reports, stamps) are created via CREATE TABLE IF NOT EXISTS, so they exist too
    const tableNames = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((t) => t.name);
    assert.ok(tableNames.includes('road_reports'));
    assert.ok(tableNames.includes('stamps'));
    db.close();
    assert.doesNotThrow(() => openDb(path).close()); // re-running must not throw (ensureColumn must be idempotent)
  } finally {
    for (const suffix of ['', '-wal', '-shm']) fs.rmSync(path + suffix, { force: true });
  }
});

test('dest_landmark: optional, stored, and returned in customer/merchant/courier order views', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const placed = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx, { dest_landmark: 'بجانب مسجد عمر، مقابل الصيدلية' }) });
  assert.equal(placed.status, 201);
  assert.equal(placed.body.order.dest_landmark, 'بجانب مسجد عمر، مقابل الصيدلية');
  const id = placed.body.order.id;

  const withoutLandmark = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  assert.equal(withoutLandmark.body.order.dest_landmark, null); // optional, absent by default

  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${id}/status`, { token: m, body: { status: s } });
  const merchantView = await call('GET', `/orders/${id}`, { token: m });
  assert.equal(merchantView.body.order.dest_landmark, 'بجانب مسجد عمر، مقابل الصيدلية');
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });
  await call('POST', `/courier/orders/${id}/claim`, { token: k });
  const courierView = await call('GET', `/orders/${id}`, { token: k });
  assert.equal(courierView.body.order.dest_landmark, 'بجانب مسجد عمر، مقابل الصيدلية');

  const tooLong = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx, { dest_landmark: 'x'.repeat(121) }) });
  assert.equal(tooLong.status, 400);
});

test('per-line substitution: merchant proposes, customer accepts -> totals recomputed atomically, stock moves original->substitute', async () => {
  const ctx = await setup(); const { call, login, store, product, db } = ctx;
  const t = await login('customer@demo.local');
  const mt = await login('grocery1@demo.local');
  const rice = product('بقالة الأمل', 'أرز بسمتي'); // 1200 agorot/kg
  const sugar = product('بقالة الأمل', 'سكر أبيض'); // 500 agorot/kg
  const riceBefore = rice.stock_qty, sugarBefore = sugar.stock_qty;

  const order = { store_id: store('بقالة الأمل').id, items: [{ product_id: rice.id, quantity: 2 }], address: near, payment_method: 'cash', allow_substitution: true };
  const placed = await call('POST', '/orders', { token: t, body: order });
  assert.equal(placed.body.order.allow_substitution, 1);
  const id = placed.body.order.id;
  const itemId = placed.body.order.items[0].id;
  assert.equal(placed.body.order.items[0].substitution_state, 'none');
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty, riceBefore - 2);

  // before the merchant has even accepted the order, proposing is rejected (nothing to substitute yet)
  const tooEarly = await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: mt, body: { substitute_product_id: sugar.id } });
  assert.equal(tooEarly.status, 409); assert.equal(tooEarly.body.error, 'invalid_order_status');

  await call('POST', `/orders/${id}/status`, { token: mt, body: { status: 'accepted' } });
  await call('POST', `/orders/${id}/status`, { token: mt, body: { status: 'preparing' } });

  const proposed = await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: mt, body: { substitute_product_id: sugar.id } });
  assert.equal(proposed.status, 200);
  const proposedItem = proposed.body.order.items.find((i) => i.id === itemId);
  assert.equal(proposedItem.substitution_state, 'proposed');
  assert.equal(proposedItem.substitute_name, 'سكر أبيض');
  assert.equal(proposedItem.substitute_price_delta_cents, sugar.price_cents - rice.price_cents); // computed server-side, never trusted from the client
  // product_id/price are untouched until the customer responds
  assert.equal(proposedItem.product_id, rice.id);

  const accepted = await call('POST', `/orders/${id}/items/${itemId}/substitution-response`, { token: t, body: { decision: 'accept' } });
  assert.equal(accepted.status, 200);
  const acceptedItem = accepted.body.order.items.find((i) => i.id === itemId);
  assert.equal(acceptedItem.substitution_state, 'accepted');
  assert.equal(acceptedItem.product_id, sugar.id);
  assert.equal(acceptedItem.unit_price_cents, sugar.price_cents);
  assert.equal(accepted.body.order.subtotal_cents, sugar.price_cents * 2);
  assert.equal(accepted.body.order.total_cents, sugar.price_cents * 2 + accepted.body.order.delivery_fee_cents);

  // stock decremented only on accept: original line's hold is released, substitute's stock is taken instead
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty, riceBefore);
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(sugar.id).stock_qty, sugarBefore - 2);

  // an already-accepted line cannot be re-proposed or re-responded to
  assert.equal((await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: mt, body: { substitute_product_id: rice.id } })).body.error, 'already_accepted');
  assert.equal((await call('POST', `/orders/${id}/items/${itemId}/substitution-response`, { token: t, body: { decision: 'accept' } })).body.error, 'no_pending_proposal');
});

test('per-line substitution: reject leaves totals/stock unchanged; gated by allow_substitution, store ownership, and substitute validity', async () => {
  const ctx = await setup(); const { call, login, store, product, db } = ctx;
  const t = await login('customer@demo.local');
  const other = await login('restaurant1@demo.local'); // wrong store's merchant
  const mt = await login('grocery1@demo.local');
  const rice = product('بقالة الأمل', 'أرز بسمتي');
  const sugar = product('بقالة الأمل', 'سكر أبيض');
  const can = product('بقالة الأمل', 'معلبة حمص'); // piece unit, incompatible with a fractional kg quantity

  // order placed WITHOUT opting into substitution
  const noOptIn = await call('POST', '/orders', { token: t, body: { store_id: store('بقالة الأمل').id, items: [{ product_id: rice.id, quantity: 1 }], address: near, payment_method: 'cash' } });
  assert.equal(noOptIn.body.order.allow_substitution, 0);
  const noOptInItemId = noOptIn.body.order.items[0].id;
  await call('POST', `/orders/${noOptIn.body.order.id}/status`, { token: mt, body: { status: 'accepted' } });
  const blocked = await call('POST', `/orders/${noOptIn.body.order.id}/items/${noOptInItemId}/propose-substitution`, { token: mt, body: { substitute_product_id: sugar.id } });
  assert.equal(blocked.status, 422); assert.equal(blocked.body.error, 'substitution_not_allowed');

  // order placed WITH opt-in, for the reject/ownership/validity cases below
  const order = { store_id: store('بقالة الأمل').id, items: [{ product_id: rice.id, quantity: 1.5 }], address: near, payment_method: 'cash', allow_substitution: true };
  const placed = await call('POST', '/orders', { token: t, body: order });
  const id = placed.body.order.id;
  const itemId = placed.body.order.items[0].id;
  await call('POST', `/orders/${id}/status`, { token: mt, body: { status: 'accepted' } });
  await call('POST', `/orders/${id}/status`, { token: mt, body: { status: 'preparing' } });

  // another merchant cannot propose on a store they don't own
  assert.equal((await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: other, body: { substitute_product_id: sugar.id } })).status, 404);
  // substitute must belong to the same store
  const foreignProduct = product('فلافل الحارة', 'فلافل سندوتش');
  const foreign = await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: mt, body: { substitute_product_id: foreignProduct.id } });
  assert.equal(foreign.body.error, 'invalid_substitute_product');
  // substitute's unit must still satisfy the original line's (already-valid) quantity (1.5, piece-only can't take a half unit)
  const badUnit = await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: mt, body: { substitute_product_id: can.id } });
  assert.equal(badUnit.body.error, 'invalid_quantity');

  const proposed = await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: mt, body: { substitute_product_id: sugar.id } });
  assert.equal(proposed.status, 200);

  // a different customer (and the merchant) cannot respond to someone else's proposal
  db.prepare("INSERT INTO users (email,password_hash,name,phone,role) VALUES ('oc@demo.local',(SELECT password_hash FROM users WHERE id=1),'OC','+970599000999','customer')").run();
  const otherCustomer = await login('oc@demo.local');
  assert.equal((await call('POST', `/orders/${id}/items/${itemId}/substitution-response`, { token: otherCustomer, body: { decision: 'reject' } })).status, 404);

  const subtotalBeforeResponse = proposed.body.order.subtotal_cents;
  const riceStockBeforeResponse = db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty;
  const sugarStockBeforeResponse = db.prepare('SELECT stock_qty FROM products WHERE id=?').get(sugar.id).stock_qty;

  const rejected = await call('POST', `/orders/${id}/items/${itemId}/substitution-response`, { token: t, body: { decision: 'reject' } });
  assert.equal(rejected.status, 200);
  const rejectedItem = rejected.body.order.items.find((i) => i.id === itemId);
  assert.equal(rejectedItem.substitution_state, 'rejected');
  assert.equal(rejectedItem.product_id, rice.id); // line itself is untouched by a rejection
  assert.equal(rejected.body.order.subtotal_cents, subtotalBeforeResponse); // totals untouched
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty, riceStockBeforeResponse);
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(sugar.id).stock_qty, sugarStockBeforeResponse);

  // the merchant can propose again (e.g. a different substitute) after a rejection
  const reProposed = await call('POST', `/orders/${id}/items/${itemId}/propose-substitution`, { token: mt, body: { substitute_product_id: sugar.id } });
  assert.equal(reProposed.status, 200);

  // insufficient substitute stock at accept-time rolls back the whole transaction
  db.prepare('UPDATE products SET stock_qty=0 WHERE id=?').run(sugar.id);
  const oos = await call('POST', `/orders/${id}/items/${itemId}/substitution-response`, { token: t, body: { decision: 'accept' } });
  assert.equal(oos.status, 409); assert.equal(oos.body.error, 'out_of_stock');
  assert.equal(db.prepare('SELECT substitution_state FROM order_items WHERE id=?').get(itemId).substitution_state, 'proposed'); // unchanged, not accepted
  assert.equal(db.prepare('SELECT stock_qty FROM products WHERE id=?').get(rice.id).stock_qty, riceStockBeforeResponse); // not touched either
});

// ---------- courier cash ledger (JWA-68) ----------
const deliverCashOrder = async (ctx, { customerToken, merchantToken, courierToken }) => {
  const { call } = ctx;
  const placed = await call('POST', '/orders', { token: customerToken, body: restaurantOrder(ctx) });
  const id = placed.body.order.id;
  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${id}/status`, { token: merchantToken, body: { status: s } });
  await call('POST', `/courier/orders/${id}/claim`, { token: courierToken });
  await call('POST', `/orders/${id}/status`, { token: courierToken, body: { status: 'picked_up' } });
  const delivered = await call('POST', `/orders/${id}/status`, { token: courierToken, body: { status: 'delivered' } });
  return { id, total_cents: delivered.body.order.total_cents };
};

test('courier cash ledger: a row is created on delivery of a cash order, scoped to the delivering courier only', async () => {
  const ctx = await setup(); const { call, login, db } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });

  // a customer cannot read a courier's cash endpoint
  assert.equal((await call('GET', '/courier/cash', { token: c })).status, 403);

  const before = await call('GET', '/courier/cash', { token: k });
  assert.deepEqual(before.body, { outstanding_cents: 0, entries: [] });

  const { id, total_cents } = await deliverCashOrder(ctx, { customerToken: c, merchantToken: m, courierToken: k });

  const after = await call('GET', '/courier/cash', { token: k });
  assert.equal(after.body.outstanding_cents, total_cents);
  assert.equal(after.body.entries.length, 1);
  assert.equal(after.body.entries[0].order_id, id);
  assert.equal(after.body.entries[0].amount_cents, total_cents);

  // a second courier who delivered nothing sees none of the first courier's cash
  const reg = await call('POST', '/auth/register', { body: { email: 'courier2@demo.local', password: 'password-123', name: 'K2', phone: '+970599777888', role: 'courier' } });
  assert.equal((await call('GET', '/courier/cash', { token: reg.body.token })).body.outstanding_cents, 0);

  // delivered is terminal (no outgoing transition in domain.js), so the API itself
  // cannot re-deliver the same order and double-insert the ledger row
  assert.equal((await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivered' } })).status, 409);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM courier_cash WHERE order_id=?').get(id).n, 1);
});

test('courier cash ledger: never created for a card order, nor when an order is force-delivered by an admin with no courier ever assigned', async () => {
  const ctx = await setup(); const { call, login, db, store } = ctx;
  const [c, m, k, a] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local'), await login('admin@demo.local')];

  // card payments are feature-flagged off (CARD_PAYMENTS_ENABLED), so a card order can't be
  // placed through POST /orders in this test run; synthesize an already-picked-up card order
  // directly (same technique already used above in this file for otherwise-unreachable state)
  // to exercise the `o.payment_method === 'cash'` guard on the actual delivery code path.
  const customerId = db.prepare("SELECT id FROM users WHERE email='customer@demo.local'").get().id;
  const courierId = db.prepare("SELECT id FROM users WHERE email='courier@demo.local'").get().id;
  const storeId = store('فلافل الحارة').id;
  const cardOrderId = Number(db.prepare(`INSERT INTO orders (customer_id,store_id,courier_id,status,payment_method,payment_status,subtotal_cents,delivery_fee_cents,total_cents,dest_line,dest_lat,dest_lng)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(customerId, storeId, courierId, 'picked_up', 'card', 'paid', 1000, 500, 1500, near.line, near.lat, near.lng).lastInsertRowid);
  assert.equal((await call('POST', `/orders/${cardOrderId}/status`, { token: k, body: { status: 'delivered' } })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM courier_cash WHERE order_id=?').get(cardOrderId).n, 0);

  // a cash order can be force-delivered by an admin without ever being claimed by a courier
  const placed = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  const id = placed.body.order.id;
  for (const s of ['accepted', 'preparing', 'ready']) await call('POST', `/orders/${id}/status`, { token: m, body: { status: s } });
  assert.equal(db.prepare('SELECT courier_id FROM orders WHERE id=?').get(id).courier_id, null);
  assert.equal((await call('POST', `/orders/${id}/status`, { token: a, body: { status: 'picked_up' } })).status, 200);
  const delivered = await call('POST', `/orders/${id}/status`, { token: a, body: { status: 'delivered' } });
  assert.equal(delivered.status, 200);
  assert.equal(delivered.body.order.payment_status, 'paid'); // cash is still marked collected...
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM courier_cash WHERE order_id=?').get(id).n, 0); // ...but there's no courier to log a ledger entry against
});

test('admin: GET /admin/courier-cash lists unremitted cash grouped per courier; POST .../remit marks it remitted (fully or partially)', async () => {
  const ctx = await setup(); const { call, login, db } = ctx;
  const [c, m, k, a] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local'), await login('admin@demo.local')];
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });
  const courierId = db.prepare("SELECT id FROM users WHERE email='courier@demo.local'").get().id;
  const adminId = db.prepare("SELECT id FROM users WHERE email='admin@demo.local'").get().id;

  const o1 = await deliverCashOrder(ctx, { customerToken: c, merchantToken: m, courierToken: k });
  const o2 = await deliverCashOrder(ctx, { customerToken: c, merchantToken: m, courierToken: k });

  // merchant/courier roles are forbidden from the admin endpoints
  assert.equal((await call('GET', '/admin/courier-cash', { token: k })).status, 403);
  assert.equal((await call('POST', '/admin/courier-cash/remit', { token: k, body: { courier_id: courierId } })).status, 403);

  const list = await call('GET', '/admin/courier-cash', { token: a });
  assert.equal(list.status, 200);
  const entry = list.body.couriers.find((x) => x.courier_id === courierId);
  assert.equal(entry.outstanding_cents, o1.total_cents + o2.total_cents);
  assert.equal(entry.entries.length, 2);

  // unknown courier_id in the remit body
  assert.equal((await call('POST', '/admin/courier-cash/remit', { token: a, body: { courier_id: 999999 } })).status, 422);
  // an order_id that is not actually outstanding for this courier is rejected, not silently ignored
  const badIds = await call('POST', '/admin/courier-cash/remit', { token: a, body: { courier_id: courierId, order_ids: [999999] } });
  assert.equal(badIds.status, 422); assert.equal(badIds.body.error, 'not_outstanding_for_courier');

  // partial remit: only o1
  const partial = await call('POST', '/admin/courier-cash/remit', { token: a, body: { courier_id: courierId, order_ids: [o1.id] } });
  assert.equal(partial.status, 200);
  assert.equal(partial.body.remitted_count, 1);
  assert.equal(partial.body.remitted_cents, o1.total_cents);
  assert.equal((await call('GET', '/courier/cash', { token: k })).body.outstanding_cents, o2.total_cents);
  const row1 = db.prepare('SELECT remitted_at, remitted_by_admin FROM courier_cash WHERE order_id=?').get(o1.id);
  assert.ok(row1.remitted_at);
  assert.equal(row1.remitted_by_admin, adminId);

  // remit the rest (no order_ids = entire outstanding balance for that courier)
  const rest = await call('POST', '/admin/courier-cash/remit', { token: a, body: { courier_id: courierId } });
  assert.equal(rest.body.remitted_count, 1);
  assert.equal(rest.body.remitted_cents, o2.total_cents);
  assert.equal((await call('GET', '/courier/cash', { token: k })).body.outstanding_cents, 0);
  assert.equal((await call('GET', '/admin/courier-cash', { token: a })).body.couriers.length, 0); // nothing left outstanding for anyone

  // remitting again is a no-op, not an error
  assert.deepEqual((await call('POST', '/admin/courier-cash/remit', { token: a, body: { courier_id: courierId } })).body, { remitted_count: 0, remitted_cents: 0 });
});

// ---------- road reports (Wave 3 #1, JWA-72) ----------
test('domain: routeMidpoint/matchRoadReport pick the worst-case (largest extra_minutes) active report covering the route midpoint, and ignore ones that do not', () => {
  const mid = routeMidpoint(31.9038, 35.2034, 31.9040, 35.2036);
  assert.ok(Math.abs(mid.lat - 31.9039) < 1e-6 && Math.abs(mid.lng - 35.2035) < 1e-6);

  const far = { lat: 31.5326, lng: 35.0998, radius_m: 3000, extra_minutes: 50, kind: 'closure' }; // Hebron: nowhere near the route
  const small = { lat: mid.lat, lng: mid.lng, radius_m: 50, extra_minutes: 10, kind: 'checkpoint_delay' };
  const big = { lat: mid.lat, lng: mid.lng, radius_m: 50, extra_minutes: 30, kind: 'power_outage' };
  assert.equal(matchRoadReport([far], 31.9038, 35.2034, 31.9040, 35.2036), null);
  const winner = matchRoadReport([far, small, big], 31.9038, 35.2034, 31.9040, 35.2036);
  assert.equal(winner.kind, 'power_outage'); // worst case (30 > 10), not first-match
  assert.equal(winner.extra_minutes, 30);
});

test('POST /road-reports: only courier/merchant/admin may report, fields are bounded per WAVE3_BRIEF, and location must be in Palestine', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const [c, k, m, a] = [await login('customer@demo.local'), await login('courier@demo.local'), await login('restaurant1@demo.local'), await login('admin@demo.local')];
  const good = { city_id: 'ramallah', lat: 31.9039, lng: 35.2035, radius_m: 500, kind: 'checkpoint_delay', extra_minutes: 20, ttl_minutes: 60 };

  assert.equal((await call('POST', '/road-reports', { body: good })).status, 401); // anonymous
  assert.equal((await call('POST', '/road-reports', { token: c, body: good })).status, 403); // customer cannot report
  assert.equal((await call('POST', '/road-reports', { token: k, body: good })).status, 201); // courier can
  assert.equal((await call('POST', '/road-reports', { token: m, body: good })).status, 201); // merchant can
  assert.equal((await call('POST', '/road-reports', { token: a, body: good })).status, 201); // admin can

  // bounds from the brief: radius_m<=3000, extra_minutes<=90, ttl_minutes<=240, kind enum
  assert.equal((await call('POST', '/road-reports', { token: k, body: { ...good, radius_m: 3001 } })).status, 400);
  assert.equal((await call('POST', '/road-reports', { token: k, body: { ...good, extra_minutes: 91 } })).status, 400);
  assert.equal((await call('POST', '/road-reports', { token: k, body: { ...good, ttl_minutes: 241 } })).status, 400);
  assert.equal((await call('POST', '/road-reports', { token: k, body: { ...good, kind: 'traffic_jam' } })).status, 400);
  assert.equal((await call('POST', '/road-reports', { token: k, body: { ...good, lat: 40, lng: 40 } })).status, 422); // outside Palestine
});

test('GET /road-reports only lists active (non-expired) reports; expired ones stop affecting ETA', async () => {
  const ctx = await setup(); const { call, login, db } = ctx;
  const k = await login('courier@demo.local');
  const mid = routeMidpoint(31.9038, 35.2034, 31.9040, 35.2036); // between فلافل الحارة and `near`
  const created = await call('POST', '/road-reports', { token: k, body: { city_id: 'ramallah', lat: mid.lat, lng: mid.lng, radius_m: 200, kind: 'closure', extra_minutes: 25, ttl_minutes: 60 } });
  assert.equal(created.status, 201);
  const reportId = created.body.road_report.id;

  const active = await call('GET', '/road-reports');
  assert.equal(active.status, 200);
  assert.ok(active.body.road_reports.some((r) => r.id === reportId));

  // simulate ttl having elapsed (no cron job in this codebase; expiry is read-time)
  db.prepare("UPDATE road_reports SET expires_at = datetime('now', '-1 minute') WHERE id=?").run(reportId);
  const afterExpiry = await call('GET', '/road-reports');
  assert.ok(!afterExpiry.body.road_reports.some((r) => r.id === reportId));
});

test('DELETE /road-reports/:id is admin-only', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const [k, m, a] = [await login('courier@demo.local'), await login('restaurant1@demo.local'), await login('admin@demo.local')];
  const r = await call('POST', '/road-reports', { token: k, body: { city_id: 'ramallah', lat: 31.9039, lng: 35.2035, radius_m: 200, kind: 'closure', extra_minutes: 25, ttl_minutes: 60 } });
  const id = r.body.road_report.id;

  assert.equal((await call('DELETE', `/road-reports/${id}`, { token: k })).status, 403); // reporter is not admin
  assert.equal((await call('DELETE', `/road-reports/${id}`, { token: m })).status, 403);
  assert.equal((await call('DELETE', `/road-reports/${id}`, { token: a })).status, 200);
  assert.equal((await call('DELETE', `/road-reports/${id}`, { token: a })).status, 404); // already gone
});

test('GET /stores and POST /orders add extra_minutes to eta_minutes and expose eta_reason when the route midpoint is inside an active road report', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const [c, k] = [await login('customer@demo.local'), await login('courier@demo.local')];
  const falafelId = store('فلافل الحارة').id;

  const listBefore = await call('GET', `/stores?lat=${near.lat}&lng=${near.lng}`);
  const rowBefore = listBefore.body.stores.find((s) => s.id === falafelId);
  assert.equal(rowBefore.eta_reason, null);
  const etaBefore = rowBefore.eta_minutes;

  const mid = routeMidpoint(near.lat, near.lng, 31.9038, 35.2034);
  await call('POST', '/road-reports', { token: k, body: { city_id: 'ramallah', lat: mid.lat, lng: mid.lng, radius_m: 100, kind: 'checkpoint_delay', extra_minutes: 18, ttl_minutes: 60 } });

  const listAfter = await call('GET', `/stores?lat=${near.lat}&lng=${near.lng}`);
  const rowAfter = listAfter.body.stores.find((s) => s.id === falafelId);
  assert.equal(rowAfter.eta_reason, 'checkpoint_delay');
  assert.equal(rowAfter.eta_minutes, etaBefore + 18);

  const placed = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  assert.equal(placed.status, 201);
  assert.equal(placed.body.eta_reason, 'checkpoint_delay');
  assert.equal(placed.body.eta_minutes, etaBefore + 18);
});

// ---------- merchant-funded stamp card (Wave 3 #2, JWA-72) ----------
test('PATCH /stores/:id validates and sets stamp_goal (3..15, nullable)/stamp_reward_cents, owner/admin only', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const [m, otherM, a] = [await login('restaurant1@demo.local'), await login('grocery1@demo.local'), await login('admin@demo.local')];
  const id = store('فلافل الحارة').id;

  assert.equal((await call('PATCH', `/stores/${id}`, { token: otherM, body: { stamp_goal: 5 } })).status, 403); // not this store's merchant
  assert.equal((await call('PATCH', `/stores/${id}`, { token: m, body: { stamp_goal: 2 } })).status, 400); // below min 3
  assert.equal((await call('PATCH', `/stores/${id}`, { token: m, body: { stamp_goal: 16 } })).status, 400); // above max 15

  const set = await call('PATCH', `/stores/${id}`, { token: m, body: { stamp_goal: 3, stamp_reward_cents: 1000 } });
  assert.equal(set.status, 200);
  assert.equal(set.body.store.stamp_goal, 3);
  assert.equal(set.body.store.stamp_reward_cents, 1000);

  const cleared = await call('PATCH', `/stores/${id}`, { token: a, body: { stamp_goal: null } }); // admin can clear it too
  assert.equal(cleared.status, 200);
  assert.equal(cleared.body.store.stamp_goal, null);

  await call('PATCH', `/stores/${id}`, { token: m, body: { stamp_goal: 3, stamp_reward_cents: 1000 } }); // restore for the next test
});

test('stamp card: count increments on delivery, GET /me/stamps reflects progress, reaching the goal discounts (capped by stamp_reward_cents) the NEXT order and resets the cycle', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const storeId = store('فلافل الحارة').id;
  await call('PATCH', `/stores/${storeId}`, { token: m, body: { stamp_goal: 3, stamp_reward_cents: 1000 } }); // 1000 agorot = 10 ILS, goal 3 stamps
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });

  const emptyStamps = await call('GET', '/me/stamps', { token: c });
  assert.deepEqual(emptyStamps.body.stamps, []); // nothing yet

  for (let i = 0; i < 3; i++) await deliverCashOrder(ctx, { customerToken: c, merchantToken: m, courierToken: k });

  const afterThree = await call('GET', '/me/stamps', { token: c });
  const row = afterThree.body.stamps.find((s) => s.store_id === storeId);
  assert.equal(row.count, 3);
  assert.equal(row.stamp_goal, 3);

  // 4th order: goal reached on the prior delivered order earns a discount on THIS order,
  // capped by stamp_reward_cents (1000); فلافل سندوتش x3 = 1800 agorot subtotal, so discount = min(1000,1800) = 1000
  const rewarded = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  assert.equal(rewarded.status, 201);
  assert.equal(rewarded.body.order.loyalty_discount_cents, 1000);
  assert.equal(rewarded.body.order.subtotal_cents, 1800);
  assert.equal(rewarded.body.order.total_cents, 1800 + rewarded.body.order.delivery_fee_cents - 1000);

  // cycle reset immediately on redemption, before the reward order is even delivered
  const afterRedeem = await call('GET', '/me/stamps', { token: c });
  assert.equal(afterRedeem.body.stamps.find((s) => s.store_id === storeId).count, 0);

  // a 5th order placed right after does NOT get a second discount (cycle already consumed)
  const notRewarded = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  assert.equal(notRewarded.body.order.loyalty_discount_cents, 0);
});

test('stamp card discount is capped by the order\'s own subtotal (cannot push total below the delivery fee)', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const storeId = store('فلافل الحارة').id;
  await call('PATCH', `/stores/${storeId}`, { token: m, body: { stamp_goal: 3, stamp_reward_cents: 100000 } }); // reward far exceeds any order subtotal
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });

  for (let i = 0; i < 3; i++) await deliverCashOrder(ctx, { customerToken: c, merchantToken: m, courierToken: k });

  const rewarded = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) }); // subtotal = 1800 agorot (3x600), above min_order_cents
  assert.equal(rewarded.status, 201);
  assert.equal(rewarded.body.order.subtotal_cents, 1800);
  assert.equal(rewarded.body.order.loyalty_discount_cents, 1800); // capped at subtotal, not the configured 100000
  assert.equal(rewarded.body.order.total_cents, rewarded.body.order.delivery_fee_cents); // subtotal fully offset, only delivery fee remains
});

// ---------- abuse review (Wave 3, JWA-75) ----------
// Found while reviewing JWA-72 for stamp fraud: the eligibility check (read
// stampRow, decide stampGoalReached) originally ran BEFORE `await charge(...)`,
// which yields the event loop — a second concurrent POST /orders for the same
// customer could in principle start, also read the not-yet-reset stamp count,
// and also qualify, before either request's transaction committed the reset.
// Confirmed the underlying mechanism is real with a minimal, isolated Fastify
// route reproducing the exact same read -> await -> write shape (two
// concurrent app.inject() calls via Promise.all DID interleave and both saw
// the stale read there). Could NOT reproduce it end-to-end through the real
// /orders handler under this same Promise.all+inject() harness, though:
// added debug logging and confirmed the two injected requests run fully
// serialized through this route's actual preHandler/hook chain (the second
// request's eligibility read only happens after the first's COMMIT), so
// THIS test passes identically with or without the fix below and is not a
// reliable regression guard for the race by itself — it only pins the
// correctness invariant (at most one reward redeemed per cycle). Fixed
// anyway in app.js (re-verify eligibility atomically, with no intervening
// await, right before the write) as cheap, strictly-safer defense in depth:
// it's a few lines, cannot regress the non-concurrent path (confirmed by the
// full suite below), and removes the theoretical opening for any future
// change that adds a real await between the read and the commit (e.g. a
// real payment gateway).
test('abuse/JWA-75: firing two orders at once right after reaching the stamp goal cannot double-redeem the same reward cycle', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const [c, m, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const storeId = store('فلافل الحارة').id;
  await call('PATCH', `/stores/${storeId}`, { token: m, body: { stamp_goal: 3, stamp_reward_cents: 1000 } });
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 31.9040, lng: 35.2036 } });

  for (let i = 0; i < 3; i++) await deliverCashOrder(ctx, { customerToken: c, merchantToken: m, courierToken: k });

  // goal reached; place two orders concurrently instead of sequentially
  const [a, b] = await Promise.all([
    call('POST', '/orders', { token: c, body: restaurantOrder(ctx) }),
    call('POST', '/orders', { token: c, body: restaurantOrder(ctx) }),
  ]);
  assert.equal(a.status, 201); assert.equal(b.status, 201);
  const discounts = [a.body.order.loyalty_discount_cents, b.body.order.loyalty_discount_cents];
  assert.equal(discounts[0] + discounts[1], 1000); // exactly one reward redeemed across both orders, not two
  assert.ok(discounts.includes(0));

  const stamps = await call('GET', '/me/stamps', { token: c });
  assert.equal(stamps.body.stamps.find((s) => s.store_id === storeId).count, 0); // reset exactly once, not left inconsistent
});

// Stamp count only moves on an authorized status transition (canTransition:
// only courier/admin may move picked_up -> delivered) — a customer cannot
// forge delivery to farm stamps by calling the status endpoint on their own order.
test('abuse/JWA-75: a customer cannot self-mark their own order delivered to farm stamp progress', async () => {
  const ctx = await setup(); const { call, login, store } = ctx;
  const [c, m] = [await login('customer@demo.local'), await login('restaurant1@demo.local')];
  const storeId = store('فلافل الحارة').id;
  await call('PATCH', `/stores/${storeId}`, { token: m, body: { stamp_goal: 3, stamp_reward_cents: 1000 } });

  const placed = await call('POST', '/orders', { token: c, body: restaurantOrder(ctx) });
  const id = placed.body.order.id;
  assert.equal((await call('POST', `/orders/${id}/status`, { token: c, body: { status: 'delivered' } })).status, 409);
  assert.equal((await call('POST', `/orders/${id}/status`, { token: c, body: { status: 'picked_up' } })).status, 409);

  const stamps = await call('GET', '/me/stamps', { token: c });
  assert.deepEqual(stamps.body.stamps, []); // no progress recorded from the forged attempts
});

// The brief caps individual fields (radius/extra_minutes/ttl/kind) but a
// single reporter can still post up to the rate limit every minute, each
// covering up to 3km for up to 4 hours — this test pins that the rate limit
// is the only throttle (no per-reporter cap on simultaneously active reports),
// so QA_REPORT_WAVE3.md can cite an exact, verified number rather than guessing.
test('abuse/JWA-75: POST /road-reports rate limit (10/min) is the only throttle on report volume, confirmed enforced', async () => {
  const ctx = await setup(); const { call, login } = ctx;
  const k = await login('courier@demo.local');
  const body = (i) => ({ city_id: 'ramallah', lat: 31.90 + i * 0.001, lng: 35.20 + i * 0.001, radius_m: 3000, kind: 'closure', extra_minutes: 90, ttl_minutes: 240 });

  const results = [];
  for (let i = 0; i < 11; i++) results.push((await call('POST', '/road-reports', { token: k, body: body(i) })).status);
  assert.equal(results.filter((s) => s === 201).length, 10); // exactly the documented cap got through
  assert.equal(results[10], 429); // the 11th in the same minute is rejected

  // all 10 that got through are simultaneously active, independent locations, worst-case size allowed
  const active = await call('GET', '/road-reports');
  assert.equal(active.body.road_reports.filter((r) => r.reporter_id === active.body.road_reports[0].reporter_id).length >= 10, true);
});
