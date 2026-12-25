import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { seed, seedDemoUsers } from '../src/seed.js';
import { deliveryFeeCents, haversineKm, canTransition, isValidQuantity, isLocationStale, MAX_ACTIVE_ORDERS_PER_COURIER } from '../src/domain.js';

function setup() {
  const db = openDb(':memory:'); seed(db); seedDemoUsers(db, 'password-123');
  const app = buildApp({ db, jwtSecret: 't' });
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
  const ctx = setup(); const { call } = ctx;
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
  const { call } = setup();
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
  const { call, store } = setup();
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
  const { call, store } = setup();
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
  const { call } = setup();
  const r = await call('GET', '/search?q=فلافل');
  assert.ok(r.body.stores.some((s) => s.name.includes('فلافل')));
  const p = await call('GET', '/search?q=آيفون');
  assert.ok(p.body.products.some((x) => x.name.includes('آيفون') && x.store_name === 'موبايل زون'));
});

test('order placement: restaurant, server-side pricing, auth required', async () => {
  const ctx = setup(); const { call, login } = ctx;
  assert.equal((await call('POST', '/orders', { body: restaurantOrder(ctx) })).status, 401);
  const t = await login('customer@demo.local');
  const r = await call('POST', '/orders', { token: t, body: restaurantOrder(ctx) });
  assert.equal(r.status, 201);
  assert.equal(r.body.order.subtotal_cents, 1800); // 3 * 600 agorot, server price ignores any client tampering
  assert.equal(r.body.order.total_cents, 1800 + r.body.order.delivery_fee_cents);
  assert.equal(r.body.order.delivery_code, null); // restaurant category does not require a delivery code, so none is generated
});

test('rejects below-minimum, outside-Palestine, out-of-range, invalid item, closed store, ordering from a mall', async () => {
  const ctx = setup(); const { call, login, db, store, product } = ctx;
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
  const ctx = setup(); const { call, login, db, store, product } = ctx;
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
  const ctx = setup(); const { call, login, db, store, product } = ctx;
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
  const ctx = setup(); const { call, login, store, product } = ctx;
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
  const ctx = setup(); const { call, login, store, product } = ctx;
  const t = await login('customer@demo.local');
  const tv = product('إلكترو بلس', 'تلفزيون سامسونج 55 بوصة'); // 320000 agorot > 150000 limit
  const order = { store_id: store('إلكترو بلس').id, items: [{ product_id: tv.id, quantity: 1 }], address: near, payment_method: 'cash' };
  const r = await call('POST', '/orders', { token: t, body: order });
  assert.equal(r.status, 422); assert.equal(r.body.error, 'cod_limit_exceeded');
});

test('age-restricted product requires confirm_age', async () => {
  const ctx = setup(); const { call, login, store, product } = ctx;
  const t = await login('customer@demo.local');
  const knife = product('بقالة الأمل', 'سكين مطبخ احترافي');
  const order = { store_id: store('بقالة الأمل').id, items: [{ product_id: knife.id, quantity: 1 }], address: near, payment_method: 'cash' };
  assert.equal((await call('POST', '/orders', { token: t, body: order })).body.error, 'age_confirmation_required');
  const confirmed = await call('POST', '/orders', { token: t, body: { ...order, confirm_age: true } });
  assert.equal(confirmed.status, 201);
});

test('substitution flag is only honored for categories that allow it', async () => {
  const ctx = setup(); const { call, login, store, product } = ctx;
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
  const ctx = setup(); const { call, login, store, product } = ctx;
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
  const ctx = setup(); const { call, login, store, product, db } = ctx;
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
  const ctx = setup(); const { call, login } = ctx;
  const t = await login('customer@demo.local');
  const r = await call('POST', '/orders', { token: t, body: restaurantOrder(ctx, { payment_method: 'card', card_token: 'tok_ok' }) });
  assert.equal(r.status, 402);
  assert.equal(r.body.error, 'payment_failed');
  assert.equal(r.body.reason, 'card_payments_disabled');
});

test('full lifecycle (no delivery code category): place -> accept -> prepare -> ready -> claim -> pickup -> deliver', async () => {
  const ctx = setup(); const { call, login } = ctx;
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
  const ctx = setup(); const { call, login, store, product } = ctx;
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
  const ctx = setup(); const { call, login, store, product } = ctx;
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
  const ctx = setup(); const { call, login, store, product, db } = ctx;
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
  const ctx = setup(); const { call, login, store, product } = ctx;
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
  const ctx = setup(); const { call, login, store, db } = ctx;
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
  const ctx = setup(); const { call, login } = ctx;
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
  const ctx = setup(); const { call, login } = ctx;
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
  const ctx = setup(); const { call, login, store } = ctx;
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
  const ctx = setup(); const { call, login, db } = ctx;
  db.prepare("INSERT INTO users (email,password_hash,name,phone,role) VALUES ('c2@demo.local',(SELECT password_hash FROM users WHERE id=1),'C2','+970599444555','customer')").run();
  const [c1, c2, m1, k] = [await login('customer@demo.local'), await login('c2@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const id = (await call('POST', '/orders', { token: c1, body: restaurantOrder(ctx) })).body.order.id;
  assert.equal((await call('GET', `/orders/${id}`, { token: c2 })).status, 404);
  assert.equal((await call('GET', `/orders/${id}`, { token: k })).status, 404);
  assert.equal((await call('GET', '/orders', { token: c2 })).body.orders.length, 0);
  assert.equal((await call('GET', '/admin/stats', { token: c1 })).status, 403);
});

test('store trust badges (verified, price_match_pledge): off by default, admin-settable only, exposed in /stores and /stores/:id', async () => {
  const ctx = setup(); const { call, login, store } = ctx;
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
  const ctx = setup(); const { call, login, store } = ctx;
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
  const ctx = setup(); const { call, login, db } = ctx;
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
