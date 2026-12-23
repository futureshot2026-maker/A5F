import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { seed, seedDemoUsers } from '../src/seed.js';
import { deliveryFeeCents, haversineKm, canTransition } from '../src/domain.js';

function setup() {
  const db = openDb(':memory:'); seed(db); seedDemoUsers(db, 'password-123');
  const app = buildApp({ db, jwtSecret: 't' });
  const call = async (method, url, { token, body } = {}) => {
    const res = await app.inject({ method, url, payload: body, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
  };
  const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: 'password-123' } })).body.token;
  return { app, db, call, login };
}
const near = { line: 'Calle Falsa 1', lat: 40.4170, lng: -3.7040 };
const order = (extra = {}) => ({ restaurant_id: 1, items: [{ menu_item_id: 1, quantity: 1 }], address: near, payment_method: 'cash', ...extra });

test('domain: fee, distance and transition rules', () => {
  assert.equal(deliveryFeeCents(0), 150);
  assert.equal(deliveryFeeCents(2), 250);
  assert.ok(haversineKm(40.4168, -3.7038, 40.4200, -3.7000) < 1);
  assert.equal(canTransition('placed', 'accepted', 'restaurant'), true);
  assert.equal(canTransition('placed', 'accepted', 'customer'), false);
  assert.equal(canTransition('delivered', 'cancelled', 'admin'), false);
});

test('register, login, duplicate email, weak password, no self-service admin', async () => {
  const { call } = setup();
  const r = await call('POST', '/auth/register', { body: { email: 'a@b.co', password: 'longenough1', name: 'A' } });
  assert.equal(r.status, 201); assert.equal(r.body.user.role, 'customer');
  assert.equal((await call('POST', '/auth/register', { body: { email: 'A@B.co', password: 'longenough1', name: 'A' } })).status, 409);
  assert.equal((await call('POST', '/auth/register', { body: { email: 'c@d.co', password: 'short', name: 'A' } })).status, 400);
  const admin = await call('POST', '/auth/register', { body: { email: 'x@y.co', password: 'longenough1', name: 'X', role: 'admin' } });
  assert.equal(admin.status, 400);
  assert.equal((await call('POST', '/auth/login', { body: { email: 'a@b.co', password: 'wrong-pass' } })).status, 401);
});

test('restaurants list is sorted by distance and flags undeliverable ones', async () => {
  const { call } = setup();
  const r = await call('GET', '/restaurants?lat=40.4168&lng=-3.7038');
  assert.equal(r.status, 200); assert.equal(r.body.restaurants[0].name, 'La Parrilla');
  const far = await call('GET', '/restaurants?lat=41.5&lng=-3.0');
  assert.ok(far.body.restaurants.every((x) => x.deliverable === false));
});

test('order placement: server-side pricing, validation and auth', async () => {
  const { call, login } = setup();
  assert.equal((await call('POST', '/orders', { body: order() })).status, 401);
  const t = await login('customer@demo.local');
  const tampered = await call('POST', '/orders', { token: t, body: order({ items: [{ menu_item_id: 1, quantity: 1, price_cents: 1 }] }) });
  assert.equal(tampered.status, 201);
  assert.equal(tampered.body.order.subtotal_cents, 1890); // client-sent price_cents is ignored
});

test('order placement computes totals from the database', async () => {
  const { call, login } = setup();
  const t = await login('customer@demo.local');
  const r = await call('POST', '/orders', { token: t, body: order({ items: [{ menu_item_id: 1, quantity: 1 }, { menu_item_id: 1, quantity: 1 }] }) });
  assert.equal(r.status, 201);
  assert.equal(r.body.order.subtotal_cents, 3780);
  assert.equal(r.body.order.total_cents, 3780 + r.body.order.delivery_fee_cents);
  assert.equal(r.body.order.items.length, 1); assert.equal(r.body.order.items[0].quantity, 2);
});

test('rejects below-minimum, out-of-range, foreign menu item, closed restaurant, declined card', async () => {
  const { call, login, db } = setup();
  const t = await login('customer@demo.local');
  assert.equal((await call('POST', '/orders', { token: t, body: order({ items: [{ menu_item_id: 3, quantity: 1 }] }) })).body.error, 'below_minimum_order');
  assert.equal((await call('POST', '/orders', { token: t, body: order({ address: { line: 'Far away', lat: 41.5, lng: -3.0 } }) })).body.error, 'out_of_delivery_range');
  assert.equal((await call('POST', '/orders', { token: t, body: order({ items: [{ menu_item_id: 4, quantity: 1 }] }) })).body.error, 'invalid_item');
  assert.equal((await call('POST', '/orders', { token: t, body: order({ payment_method: 'card', card_token: 'tok_fail' }) })).status, 402);
  db.prepare('UPDATE restaurants SET is_open=0 WHERE id=1').run();
  assert.equal((await call('POST', '/orders', { token: t, body: order() })).body.error, 'restaurant_closed');
});

test('full lifecycle: place -> accept -> prepare -> ready -> claim -> pickup -> deliver', async () => {
  const { call, login } = setup();
  const [c, r, k] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const placed = await call('POST', '/orders', { token: c, body: order() });
  const id = placed.body.order.id;
  assert.equal((await call('POST', `/orders/${id}/status`, { token: c, body: { status: 'accepted' } })).status, 409); // customer cannot accept
  for (const s of ['accepted', 'preparing', 'ready']) assert.equal((await call('POST', `/orders/${id}/status`, { token: r, body: { status: s } })).status, 200);
  assert.equal((await call('POST', `/courier/orders/${id}/claim`, { token: k })).body.error, 'go_online_first');
  await call('POST', '/courier/state', { token: k, body: { online: true, lat: 40.4170, lng: -3.7040 } });
  assert.equal((await call('GET', '/courier/available', { token: k })).body.orders.length, 1);
  assert.equal((await call('POST', `/courier/orders/${id}/claim`, { token: k })).status, 200);
  assert.equal((await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'picked_up' } })).status, 200);
  await call('POST', '/courier/location', { token: k, body: { lat: 40.418, lng: -3.705 } });
  const tracked = await call('GET', `/orders/${id}`, { token: c });
  assert.equal(tracked.body.order.courier.location.lat, 40.418);
  const done = await call('POST', `/orders/${id}/status`, { token: k, body: { status: 'delivered' } });
  assert.equal(done.body.order.payment_status, 'paid'); // cash collected
  assert.deepEqual(done.body.order.events.map((e) => e.status), ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered']);
  assert.equal((await call('POST', `/orders/${id}/status`, { token: c, body: { status: 'cancelled' } })).status, 409);
});

test('only one courier can claim an order', async () => {
  const { call, login, db } = setup();
  db.prepare("INSERT INTO users (email,password_hash,name,role) VALUES ('k2@demo.local',(SELECT password_hash FROM users WHERE id=1),'K2','courier')").run();
  const [c, r, k1, k2] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local'), await login('k2@demo.local')];
  const id = (await call('POST', '/orders', { token: c, body: order() })).body.order.id;
  await call('POST', `/orders/${id}/status`, { token: r, body: { status: 'accepted' } });
  for (const k of [k1, k2]) await call('POST', '/courier/state', { token: k, body: { online: true, lat: 40.417, lng: -3.704 } });
  const results = await Promise.all([k1, k2].map((k) => call('POST', `/courier/orders/${id}/claim`, { token: k })));
  assert.deepEqual(results.map((x) => x.status).sort(), [200, 409]);
});

test('authorization isolation between users and restaurants', async () => {
  const { call, login, db } = setup();
  db.prepare("INSERT INTO users (email,password_hash,name,role) VALUES ('c2@demo.local',(SELECT password_hash FROM users WHERE id=1),'C2','customer')").run();
  const [c1, c2, r1, k] = [await login('customer@demo.local'), await login('c2@demo.local'), await login('restaurant1@demo.local'), await login('courier@demo.local')];
  const id = (await call('POST', '/orders', { token: c1, body: order() })).body.order.id;
  assert.equal((await call('GET', `/orders/${id}`, { token: c2 })).status, 404);
  assert.equal((await call('GET', `/orders/${id}`, { token: k })).status, 404);
  assert.equal((await call('GET', '/orders', { token: c2 })).body.orders.length, 0);
  assert.equal((await call('GET', '/admin/stats', { token: c1 })).status, 403);
  assert.equal((await call('PATCH', '/restaurants/2', { token: r1, body: { is_open: false } })).status, 403); // not their restaurant
  assert.equal((await call('PATCH', '/menu-items/4', { token: r1, body: { price_cents: 1 } })).status, 403);
  assert.equal((await call('PATCH', '/menu-items/1', { token: r1, body: { available: false } })).status, 200);
  assert.equal((await call('POST', '/orders', { token: c1, body: order() })).body.error, 'item_unavailable');
});

test('customer can cancel only before acceptance; admin stats work', async () => {
  const { call, login } = setup();
  const [c, r, a] = [await login('customer@demo.local'), await login('restaurant1@demo.local'), await login('admin@demo.local')];
  const id = (await call('POST', '/orders', { token: c, body: order() })).body.order.id;
  assert.equal((await call('POST', `/orders/${id}/status`, { token: c, body: { status: 'cancelled' } })).status, 200);
  const id2 = (await call('POST', '/orders', { token: c, body: order() })).body.order.id;
  await call('POST', `/orders/${id2}/status`, { token: r, body: { status: 'accepted' } });
  assert.equal((await call('POST', `/orders/${id2}/status`, { token: c, body: { status: 'cancelled' } })).status, 409);
  assert.equal((await call('GET', '/admin/stats', { token: a })).status, 200);
});
