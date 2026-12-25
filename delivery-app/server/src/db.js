import { DatabaseSync } from 'node:sqlite';

export function openDb(path = process.env.DB_PATH || ':memory:') {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      role TEXT NOT NULL CHECK (role IN ('customer','courier','merchant','admin')),
      store_id INTEGER,
      is_deleted INTEGER NOT NULL DEFAULT 0,
      deleted_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Seeded, stable reference data. Stable slugs (not surrogate ids) so other
    -- tables (stores.category) and API query params can reference categories
    -- without a join just to resolve a name.
    CREATE TABLE IF NOT EXISTS store_categories (
      slug TEXT PRIMARY KEY,
      name_ar TEXT NOT NULL,
      name_en TEXT NOT NULL,
      icon TEXT NOT NULL,
      age_restricted INTEGER NOT NULL DEFAULT 0,
      cod_limit_cents INTEGER,
      requires_delivery_code INTEGER NOT NULL DEFAULT 0,
      allows_substitution INTEGER NOT NULL DEFAULT 0,
      default_prep_minutes INTEGER NOT NULL DEFAULT 15
    );
    CREATE TABLE IF NOT EXISTS stores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL REFERENCES store_categories(slug),
      mall_id INTEGER REFERENCES stores(id),
      description TEXT,
      city_id TEXT NOT NULL DEFAULT 'ramallah',
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      address TEXT NOT NULL,
      phone TEXT,
      opening_hours TEXT,
      min_order_cents INTEGER NOT NULL DEFAULT 0,
      prep_minutes INTEGER NOT NULL DEFAULT 20,
      is_open INTEGER NOT NULL DEFAULT 1,
      -- Trust badges: never set by the merchant themselves, only by an admin
      -- (see PATCH /admin/stores/:id), so they stay a real signal rather than
      -- a self-declared claim. price_match_pledge is a merchant PROMISE that
      -- in-app prices match the in-store price, not a system-verified fact.
      verified INTEGER NOT NULL DEFAULT 0,
      price_match_pledge INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
      sku TEXT,
      unit TEXT NOT NULL DEFAULT 'piece' CHECK (unit IN ('piece','kg','g','l','ml')),
      -- NULL = stock not tracked for this product. Decremented atomically with
      -- the order insert. Declared INTEGER but kg/l products may carry a
      -- fractional remainder (e.g. 2.5kg left) — SQLite's INTEGER column
      -- affinity stores such values as REAL without complaint, which is the
      -- intentional, documented behaviour here (see domain.js quantity rules).
      stock_qty INTEGER,
      image_emoji TEXT,
      requires_prescription INTEGER NOT NULL DEFAULT 0,
      age_restricted INTEGER NOT NULL DEFAULT 0,
      brand TEXT,
      available INTEGER NOT NULL DEFAULT 1
    );
    -- Option groups (size / colour / storage...) for products that need them
    -- (restaurants, phones). An order snapshots the chosen choices so price
    -- history survives later edits to the option catalogue.
    CREATE TABLE IF NOT EXISTS product_options (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      min_choices INTEGER NOT NULL DEFAULT 1,
      max_choices INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE IF NOT EXISTS product_option_choices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      option_id INTEGER NOT NULL REFERENCES product_options(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      price_delta_cents INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS addresses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      line TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL
    );
    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL REFERENCES users(id),
      store_id INTEGER NOT NULL REFERENCES stores(id),
      courier_id INTEGER REFERENCES users(id),
      status TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      subtotal_cents INTEGER NOT NULL,
      delivery_fee_cents INTEGER NOT NULL,
      total_cents INTEGER NOT NULL,
      dest_line TEXT NOT NULL,
      dest_lat REAL NOT NULL,
      dest_lng REAL NOT NULL,
      notes TEXT,
      allow_substitution INTEGER NOT NULL DEFAULT 0,
      substitution_notes TEXT,
      -- 4-digit code the customer reads aloud to the courier at handoff.
      -- NULL for categories that don't require it. Never shown to the
      -- courier/merchant/admin via the API, only to the customer.
      delivery_code TEXT,
      bad_delivery_code_attempts INTEGER NOT NULL DEFAULT 0,
      delivery_code_locked INTEGER NOT NULL DEFAULT 0,
      failure_reason TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT 'piece',
      unit_price_cents INTEGER NOT NULL,
      -- REAL (not INTEGER) because kg/l items order in 0.5 steps; piece/g/ml
      -- items are always whole numbers, enforced in domain.js/app.js, not by
      -- a DB-level CHECK, since the valid step depends on the product's unit.
      quantity REAL NOT NULL CHECK (quantity > 0),
      -- JSON array of chosen option choices as they existed at order time:
      -- [{option_id,option_name,choice_id,label,price_delta_cents}]
      options_snapshot TEXT
    );
    CREATE TABLE IF NOT EXISTS order_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      actor_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER REFERENCES users(id),
      contact_email TEXT,
      category TEXT NOT NULL CHECK (category IN ('abuse','support','bug','other')),
      message TEXT NOT NULL,
      order_id INTEGER REFERENCES orders(id),
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS courier_state (
      courier_id INTEGER PRIMARY KEY REFERENCES users(id),
      online INTEGER NOT NULL DEFAULT 0,
      lat REAL, lng REAL,
      updated_at TEXT
    );
    -- One row per cash order once it's delivered: the courier is now physically
    -- holding that amount until an admin confirms the handover (remitted_at set).
    -- Which courier owes it is derived via orders.courier_id (not duplicated here)
    -- since a delivered order's courier never changes afterwards.
    CREATE TABLE IF NOT EXISTS courier_cash (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE REFERENCES orders(id),
      amount_cents INTEGER NOT NULL,
      collected_at TEXT NOT NULL DEFAULT (datetime('now')),
      remitted_at TEXT,
      remitted_by_admin INTEGER REFERENCES users(id)
    );
    -- Wave 3 #1: courier/merchant/admin-reported road closures, checkpoint
    -- delays, or power outages near a location. Self-expiring (no cron job
    -- in this codebase) — "active" is computed as expires_at > now() at read
    -- time, same pattern as everything else here (single Fastify process, no queue).
    CREATE TABLE IF NOT EXISTS road_reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      reporter_id INTEGER NOT NULL REFERENCES users(id),
      city_id TEXT NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      radius_m INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('closure','checkpoint_delay','power_outage')),
      extra_minutes INTEGER NOT NULL,
      ttl_minutes INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    -- Wave 3 #2: per customer/per store stamp-card progress toward that
    -- store's own stamp_goal (stores.stamp_goal/stamp_reward_cents below).
    -- count resets to 0 once a reward is redeemed on a later order, so this
    -- table only ever tracks the CURRENT cycle, not lifetime totals.
    CREATE TABLE IF NOT EXISTS stamps (
      customer_id INTEGER NOT NULL REFERENCES users(id),
      store_id INTEGER NOT NULL REFERENCES stores(id),
      count INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (customer_id, store_id)
    );
    CREATE INDEX IF NOT EXISTS idx_road_reports_expires ON road_reports(expires_at);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_products_store ON products(store_id);
    CREATE INDEX IF NOT EXISTS idx_stores_mall ON stores(mall_id);
    CREATE INDEX IF NOT EXISTS idx_courier_cash_remitted ON courier_cash(remitted_at);
  `);
  seedCategories(db);
  migrate(db);
  return db;
}

// Idempotent column additions for existing (already-deployed) databases:
// CREATE TABLE IF NOT EXISTS above only covers brand-new databases, so any
// column added after the first release needs an explicit, re-runnable
// ALTER TABLE guarded by a PRAGMA table_info check.
function ensureColumn(db, table, column, columnDdl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDdl}`);
  }
}

function migrate(db) {
  // Wave 2 #4: optional nearby-landmark text, stored alongside the existing
  // free-text address and returned to merchant/courier the same way dest_line is.
  ensureColumn(db, 'orders', 'dest_landmark', 'dest_landmark TEXT');
  // Wave 2 #1: per-line substitution proposal/response, replacing the
  // order-wide allow_substitution flag with a per-item workflow. No DB-level
  // CHECK/REFERENCES on these ALTER-added columns (SQLite ALTER TABLE ADD
  // COLUMN support for those is inconsistent across versions); the enum and
  // product existence are validated in app.js instead, same as order_items.product_id.
  ensureColumn(db, 'order_items', 'substitution_state', "substitution_state TEXT NOT NULL DEFAULT 'none'");
  ensureColumn(db, 'order_items', 'substitute_product_id', 'substitute_product_id INTEGER');
  ensureColumn(db, 'order_items', 'substitute_name', 'substitute_name TEXT');
  ensureColumn(db, 'order_items', 'substitute_price_delta_cents', 'substitute_price_delta_cents INTEGER');
  // Wave 3 #2: nullable so a store opts in explicitly; merchant sets both via
  // PATCH /stores/:id. stamp_reward_cents defaults to 0 (no monetary value)
  // until the merchant configures it, same spirit as min_order_cents' default.
  ensureColumn(db, 'stores', 'stamp_goal', 'stamp_goal INTEGER');
  ensureColumn(db, 'stores', 'stamp_reward_cents', 'stamp_reward_cents INTEGER NOT NULL DEFAULT 0');
  // Wave 3 #2: snapshot of the loyalty discount actually applied to this
  // order (0 when none), so the amount survives later changes to the store's
  // stamp_reward_cents setting.
  ensureColumn(db, 'orders', 'loyalty_discount_cents', 'loyalty_discount_cents INTEGER NOT NULL DEFAULT 0');
}

// Category reference data is fixed by the spec (stable slugs other tables and
// API clients depend on), so it is seeded unconditionally here rather than in
// seed.js, which only seeds demo stores/products/users.
function seedCategories(db) {
  if (db.prepare('SELECT COUNT(*) AS n FROM store_categories').get().n > 0) return;
  const C = db.prepare(`INSERT INTO store_categories
    (slug,name_ar,name_en,icon,age_restricted,cod_limit_cents,requires_delivery_code,allows_substitution,default_prep_minutes)
    VALUES (?,?,?,?,?,?,?,?,?)`);
  const rows = [
    ['restaurant', 'مطعم', 'Restaurant', '🍽️', 0, null, 0, 0, 20],
    ['grocery', 'بقالة', 'Grocery', '🛒', 0, null, 0, 1, 15],
    ['pharmacy', 'صيدلية', 'Pharmacy', '💊', 0, null, 1, 0, 10],
    ['mall', 'مول', 'Mall', '🏬', 0, null, 0, 0, 0],
    ['electronics', 'إلكترونيات', 'Electronics', '💻', 0, 150000, 1, 0, 15],
    ['mobile_shop', 'محلات خلويات', 'Mobile Shop', '📱', 0, 150000, 1, 0, 10],
    ['bakery', 'مخبز', 'Bakery', '🥖', 0, null, 0, 0, 10],
    ['butcher', 'لحام', 'Butcher', '🥩', 0, null, 0, 1, 15],
    ['greengrocer', 'خضار وفواكه', 'Greengrocer', '🥬', 0, null, 0, 1, 10],
    ['flowers_gifts', 'ورود وهدايا', 'Flowers & Gifts', '💐', 0, null, 0, 0, 20],
    ['other', 'أخرى', 'Other', '🏪', 0, null, 0, 0, 15],
  ];
  for (const r of rows) C.run(...r);
}
