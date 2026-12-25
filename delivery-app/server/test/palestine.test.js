import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { openDb } from '../src/db.js';
import { seed, seedDemoUsers } from '../src/seed.js';
import { isPalestinianPhone, isInPalestine, CITY_IDS, CITIES } from '../src/palestine.js';

async function setup() {
  const db = openDb(':memory:'); seed(db); seedDemoUsers(db, 'password-123');
  const app = await buildApp({ db, jwtSecret: 't' });
  const call = async (method, url, { token, body } = {}) => {
    const res = await app.inject({ method, url, payload: body, headers: token ? { authorization: `Bearer ${token}` } : {} });
    return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
  };
  const login = async (email) => (await call('POST', '/auth/login', { body: { email, password: 'password-123' } })).body.token;
  return { app, db, call, login };
}
const near = { line: 'شارع الإرسال، رام الله', lat: 31.9040, lng: 35.2036 };
function orderFor(db, extra = {}) {
  const store = db.prepare("SELECT id FROM stores WHERE name='فلافل الحارة'").get();
  const product = db.prepare("SELECT id FROM products WHERE store_id=? AND name='فلافل سندوتش'").get(store.id);
  return { store_id: store.id, items: [{ product_id: product.id, quantity: 3 }], address: near, payment_method: 'cash', ...extra };
}

test('isPalestinianPhone accepts +970/+972 5X mobile numbers and rejects everything else', () => {
  assert.equal(isPalestinianPhone('+970599123456'), true);
  assert.equal(isPalestinianPhone('+972599123456'), true);
  assert.equal(isPalestinianPhone('+970699123456'), false); // must start with 5 after country code
  assert.equal(isPalestinianPhone('0599123456'), false); // missing country code
  assert.equal(isPalestinianPhone('+1599123456'), false); // wrong country code
  assert.equal(isPalestinianPhone('+9705991234'), false); // too short
  assert.equal(isPalestinianPhone(undefined), false);
});

test('isInPalestine accepts West Bank/Gaza coordinates and rejects far-away ones', () => {
  for (const c of CITIES) assert.equal(isInPalestine(c.lat, c.lng), true, `${c.id} should be inside the bbox`);
  assert.equal(isInPalestine(40.4168, -3.7038), false); // Madrid
  assert.equal(isInPalestine(1.3521, 103.8198), false); // Singapore
});

test('registration requires a valid Palestinian phone number', async () => {
  const { call } = await setup();
  const noPhone = await call('POST', '/auth/register', { body: { email: 'nophone@test.co', password: 'longenough1', name: 'N' } });
  assert.equal(noPhone.status, 400);
  const badPhone = await call('POST', '/auth/register', { body: { email: 'bad@test.co', password: 'longenough1', name: 'N', phone: '0599123456' } });
  assert.equal(badPhone.status, 400);
  const ok = await call('POST', '/auth/register', { body: { email: 'good@test.co', password: 'longenough1', name: 'N', phone: '+970 59-912-3456', role: 'courier' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.body.user.phone, '+970599123456'); // spaces/dashes stripped
});

test('saved addresses must be inside Palestine', async () => {
  const { call, login } = await setup();
  const t = await login('customer@demo.local');
  const bad = await call('POST', '/addresses', { token: t, body: { label: 'بيت', line: 'Madrid', lat: 40.4168, lng: -3.7038 } });
  assert.equal(bad.status, 422); assert.equal(bad.body.error, 'address_outside_palestine');
  const good = await call('POST', '/addresses', { token: t, body: { label: 'بيت', line: near.line, lat: near.lat, lng: near.lng } });
  assert.equal(good.status, 201);
});

test('DELETE /me anonymizes the account, invalidates the token, and de-identifies past orders without breaking referential integrity', async () => {
  const { call, login, db } = await setup();
  const t = await login('customer@demo.local');
  const placed = await call('POST', '/orders', { token: t, body: orderFor(db, { notes: 'اتصل قبل الوصول' }) });
  const orderId = placed.body.order.id;

  const del = await call('DELETE', '/me', { token: t });
  assert.equal(del.status, 200); assert.equal(del.body.ok, true);

  // token is now rejected
  assert.equal((await call('GET', '/me', { token: t })).status, 401);
  // old email can no longer log in
  assert.equal((await call('POST', '/auth/login', { body: { email: 'customer@demo.local', password: 'password-123' } })).status, 401);

  // the order row still exists (FK intact) but its stored row is now owned by an anonymized user
  const userRow = db.prepare('SELECT * FROM users WHERE id=(SELECT customer_id FROM orders WHERE id=?)').get(orderId);
  assert.equal(userRow.is_deleted, 1);
  assert.equal(userRow.phone, null);
  assert.notEqual(userRow.email, 'customer@demo.local');
  const orderRow = db.prepare('SELECT * FROM orders WHERE id=?').get(orderId);
  assert.equal(orderRow.dest_line, '[عنوان محذوف بعد حذف الحساب]');
  assert.equal(orderRow.notes, null);
  assert.equal(orderRow.customer_id, userRow.id); // referential integrity preserved, not broken

  // the now-freed email can be re-registered
  const reRegistered = await call('POST', '/auth/register', { body: { email: 'customer@demo.local', password: 'longenough1', name: 'جديد', phone: '+970599777888' } });
  assert.equal(reRegistered.status, 201);
});

test('POST /reports supports authenticated and anonymous abuse/support reports', async () => {
  const { call, login, db } = await setup();
  const t = await login('customer@demo.local');
  const placed = await call('POST', '/orders', { token: t, body: orderFor(db) });
  const orderId = placed.body.order.id;

  const authed = await call('POST', '/reports', { token: t, body: { category: 'support', message: 'لم يصل الطلب في الوقت المحدد', order_id: orderId } });
  assert.equal(authed.status, 201);
  assert.equal(authed.body.report.category, 'support');
  assert.equal(authed.body.report.order_id, orderId);

  const anonNoContact = await call('POST', '/reports', { body: { category: 'abuse', message: 'سلوك غير لائق من المندوب' } });
  assert.equal(anonNoContact.status, 400);

  const anon = await call('POST', '/reports', { body: { category: 'abuse', message: 'سلوك غير لائق من المندوب', contact_email: 'a@b.co' } });
  assert.equal(anon.status, 201);
  assert.equal(anon.body.report.reporter_id, null);

  // courier@demo.local hasn't claimed this order, so they can't see or report on it
  const otherLogin = await login('courier@demo.local');
  const forbidden = await call('POST', '/reports', { token: otherLogin, body: { category: 'support', message: 'ليست طلبيتي', order_id: orderId } });
  assert.equal(forbidden.status, 403);

  const missingOrder = await call('POST', '/reports', { token: t, body: { category: 'bug', message: 'رقم طلب خاطئ', order_id: 999999 } });
  assert.equal(missingOrder.status, 422);
});

test('seed data: multistore categories, Palestinian cities, realistic ILS prices, phone-reachable demo accounts', async () => {
  const { db } = await setup();
  const stores = db.prepare('SELECT * FROM stores').all();
  for (const s of stores) {
    assert.ok(CITY_IDS.includes(s.city_id), `${s.name} has a known city_id`);
    assert.ok(isInPalestine(s.lat, s.lng), `${s.name} coordinates are inside Palestine`);
  }
  const countByCategory = (slug) => stores.filter((s) => s.category === slug).length;
  assert.ok(countByCategory('restaurant') >= 3);
  assert.ok(countByCategory('grocery') >= 2);
  assert.ok(countByCategory('pharmacy') >= 2);
  assert.ok(countByCategory('mobile_shop') >= 2);
  assert.ok(countByCategory('electronics') >= 1);
  assert.ok(countByCategory('bakery') >= 1);
  const mall = stores.find((s) => s.category === 'mall');
  assert.ok(mall);
  assert.equal(stores.filter((s) => s.mall_id === mall.id).length, 3);

  const products = db.prepare('SELECT * FROM products').all();
  assert.ok(products.some((p) => p.requires_prescription === 1), 'at least one prescription-only item seeded');
  assert.ok(products.some((p) => p.unit === 'kg'), 'at least one kg-priced grocery item seeded');
  // everyday categories (restaurant/grocery/pharmacy/bakery) carry realistic single-item ILS prices
  const everyday = products.filter((p) => {
    const store = stores.find((s) => s.id === p.store_id);
    return ['restaurant', 'grocery', 'pharmacy', 'bakery'].includes(store.category) && !['kg', 'l'].includes(p.unit);
  });
  for (const p of everyday) {
    assert.ok(p.price_cents >= 100 && p.price_cents <= 10000, `${p.name} price looks unrealistic: ${p.price_cents}`);
  }
  const demoUsers = db.prepare("SELECT * FROM users WHERE role IN ('customer','courier')").all();
  for (const u of demoUsers) assert.equal(isPalestinianPhone(u.phone), true, `${u.email} must have a Palestinian phone`);
});
