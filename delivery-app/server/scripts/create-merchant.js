#!/usr/bin/env node
// Admin CLI: create a merchant (store-owner) account directly against the
// database file, bypassing POST /auth/register on purpose — that endpoint
// only allows role customer/courier (see server/src/app.js), exactly
// because merchant/admin accounts must be created out-of-band by someone
// who already controls the server/DB, never via public self-registration.
//
// This repo is mid-migration from a restaurants-only v1 schema (role
// 'restaurant', table `restaurants`, users.restaurant_id) to the
// multi-category v2 schema in SPEC_MULTISTORE.md (role 'merchant', table
// `stores`, users.store_id, + category/phone/opening_hours columns). This
// script introspects the live DB at runtime (sqlite_master + PRAGMA
// table_info) instead of hard-coding either shape, so it keeps working
// unmodified on whichever schema DB_PATH actually has.
//
// Usage:
//   node server/scripts/create-merchant.js --email=<email> --name="<name>" --phone=<+970...> \
//     [--store-id=<id> | --store-name="<name>" --city=<ramallah|nablus|...> --address="<addr>" \
//      --lat=<lat> --lng=<lng> [--category=<slug>] [--description="..."] \
//      [--min-order=<ILS>] [--prep-minutes=<minutes>]]
//
// Password: set env MERCHANT_PASSWORD, or leave it unset to be prompted
// interactively (input hidden when run from a real terminal; min 8 chars,
// same rule as POST /auth/register).
// DB target: same DB_PATH env var the server uses (default ./data.sqlite
// relative to cwd), or pass --db=<path> to override.
//
// See server/scripts/README.md for worked examples and the full field list.

import bcrypt from 'bcryptjs';
import readline from 'node:readline';
import { openDb } from '../src/db.js';
import { isPalestinianPhone, CITY_IDS } from '../src/palestine.js';

const ENTER_CHARS = new Set(['\n', '\r', '\u0004']); // \u0004 = Ctrl+D / EOF
const CTRL_C = '\u0003'; // Ctrl+C
const BACKSPACE_CHARS = new Set(['\u007f', '\b']);

function fail(msg) {
  console.error(`خطأ / Error: ${msg}`);
  process.exit(1);
}

function usage() {
  console.error(`
الاستخدام:
  node server/scripts/create-merchant.js --email=<email> --name="<اسم>" --phone=<+970599000000> \\
    [--store-id=<id> | --store-name="<اسم المتجر>" --city=<${CITY_IDS.join('|')}> \\
     --address="<عنوان>" --lat=<31.9> --lng=<35.2> [--category=<slug>] [--description="..."] \\
     [--min-order=<شيكل>] [--prep-minutes=<دقائق>]]

التفاصيل الكاملة والأمثلة في server/scripts/README.md
`);
  process.exit(1);
}

function parseArgs(argv) {
  const out = {};
  for (const a of argv) {
    const m = /^--([a-zA-Z][a-zA-Z0-9-]*)(?:=([\s\S]*))?$/.exec(a);
    if (!m) fail(`وسيط غير معروف / unknown argument: ${a}`);
    const key = m[1].replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    out[key] = m[2] === undefined ? true : m[2];
  }
  return out;
}

async function promptHidden(question) {
  if (!process.stdin.isTTY) {
    // Non-interactive stdin (pipe/CI): fall back to a plain, visible read —
    // there is no way to hide input that isn't a TTY, and non-interactive
    // callers should use MERCHANT_PASSWORD instead anyway.
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await new Promise((resolve) => rl.question(question, resolve));
    rl.close();
    return answer;
  }
  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    let input = '';
    stdin.resume();
    stdin.setEncoding('utf8');
    stdin.setRawMode(true);
    const onData = (chunk) => {
      const char = chunk.toString();
      if (ENTER_CHARS.has(char)) {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(input);
        return;
      }
      if (char === CTRL_C) { process.stdout.write('\n'); process.exit(130); }
      if (BACKSPACE_CHARS.has(char)) { input = input.slice(0, -1); return; }
      input += char;
    };
    stdin.on('data', onData);
  });
}

function hasTable(db, name) {
  return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
}

function tableColumns(db, table) {
  return db.prepare(`PRAGMA table_info(${table})`).all();
}

function detectSchema(db) {
  const storeTable = hasTable(db, 'stores') ? 'stores' : 'restaurants';
  const usersSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get().sql;
  const merchantRole = usersSql.includes("'merchant'") ? 'merchant' : 'restaurant';
  const userCols = tableColumns(db, 'users').map((c) => c.name);
  const fkCol = userCols.includes('store_id') ? 'store_id' : 'restaurant_id';
  return { storeTable, merchantRole, fkCol };
}

function buildStoreRow(db, storeTable, args) {
  const provided = {
    name: args.storeName,
    category: args.category,
    cuisine: args.category, // v1 schema calls this column `cuisine`; v2 keeps it alongside the new `category` slug
    description: args.description,
    city_id: args.city,
    lat: args.lat !== undefined ? Number(args.lat) : undefined,
    lng: args.lng !== undefined ? Number(args.lng) : undefined,
    address: args.address,
    phone: args.storePhone,
    min_order_cents: args.minOrder !== undefined ? Math.round(Number(args.minOrder) * 100) : undefined,
    prep_minutes: args.prepMinutes !== undefined ? Number(args.prepMinutes) : undefined,
  };
  const cols = tableColumns(db, storeTable);
  const row = {};
  const missing = [];
  for (const c of cols) {
    if (c.name === 'id') continue;
    if (!(c.name in provided) || provided[c.name] === undefined) {
      if (c.notnull && c.dflt_value === null) missing.push(c.name);
      continue;
    }
    row[c.name] = provided[c.name];
  }
  if (missing.length) fail(`حقول مطلوبة لإنشاء متجر جديد وغير مُعطاة (أعمدة الجدول '${storeTable}'): ${missing.join(', ')}`);
  if (row.city_id !== undefined && !CITY_IDS.includes(row.city_id)) {
    fail(`مدينة غير معروفة: ${row.city_id} (المتاح: ${CITY_IDS.join(', ')})`);
  }
  if (row.lat !== undefined && row.lng !== undefined && (Number.isNaN(row.lat) || Number.isNaN(row.lng))) {
    fail('lat/lng يجب أن تكون أرقامًا');
  }
  return row;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) usage();
  if (!args.email || !args.name || !args.phone) usage();

  const email = String(args.email).trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail('بريد إلكتروني غير صالح');
  const phone = String(args.phone).trim().replace(/[\s-]/g, '');
  if (!isPalestinianPhone(phone)) fail('رقم هاتف غير فلسطيني (الصيغة المطلوبة: +970/9725XXXXXXXX)');
  const name = String(args.name).trim();
  if (!name || name.length > 80) fail('اسم غير صالح (1-80 حرفًا)');

  if (args.storeId && (args.storeName || args.address || args.lat || args.lng)) {
    fail('استخدم إما --store-id لمتجر موجود، أو --store-name وبقية حقول الإنشاء — ليس كليهما');
  }
  if (!args.storeId && !args.storeName) usage();

  let password = process.env.MERCHANT_PASSWORD;
  if (!password) {
    password = await promptHidden('كلمة مرور التاجر (8 أحرف على الأقل) / merchant password: ');
    const confirm = await promptHidden('تأكيد كلمة المرور / confirm password: ');
    if (password !== confirm) fail('كلمتا المرور غير متطابقتين');
  }
  if (!password || password.length < 8 || password.length > 100) {
    fail('كلمة المرور يجب أن تكون بين 8 و100 حرف (نفس شرط POST /auth/register)');
  }

  const dbPath = args.db || process.env.DB_PATH || './data.sqlite';
  const db = openDb(dbPath);
  const { storeTable, merchantRole, fkCol } = detectSchema(db);

  if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) {
    fail(`البريد الإلكتروني مستخدم بالفعل: ${email}`);
  }

  let storeId;
  db.exec('BEGIN');
  try {
    if (args.storeId) {
      const store = db.prepare(`SELECT * FROM ${storeTable} WHERE id=?`).get(Number(args.storeId));
      if (!store) throw new Error(`لا يوجد متجر بالمعرف ${args.storeId} في جدول ${storeTable}`);
      if (store.category === 'mall') {
        console.error('تنبيه: هذا المتجر من فئة "مول" ولا يستقبل طلبات مباشرة حسب SPEC_MULTISTORE.md — تابع فقط إذا كنت متأكدًا.');
      }
      storeId = store.id;
    } else {
      const row = buildStoreRow(db, storeTable, args);
      const cols = Object.keys(row);
      const placeholders = cols.map(() => '?').join(',');
      const r = db.prepare(`INSERT INTO ${storeTable} (${cols.join(',')}) VALUES (${placeholders})`)
        .run(...cols.map((c) => row[c]));
      storeId = Number(r.lastInsertRowid);
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const r = db.prepare(`INSERT INTO users (email,password_hash,name,phone,role,${fkCol}) VALUES (?,?,?,?,?,?)`)
      .run(email, passwordHash, name, phone, merchantRole, storeId);
    db.exec('COMMIT');
    console.log('تم إنشاء حساب تاجر بنجاح / merchant account created:');
    console.log(`  user id: ${r.lastInsertRowid}, role: ${merchantRole}, ${fkCol}: ${storeId}`);
    console.log(`  email: ${email}`);
    console.log('يمكن تسجيل الدخول الآن عبر POST /auth/login بهذا البريد وكلمة المرور.');
  } catch (e) {
    db.exec('ROLLBACK');
    fail(e.message);
  }
}

main();
