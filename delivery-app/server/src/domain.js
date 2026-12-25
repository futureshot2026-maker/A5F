// Pure business rules (no I/O) so they are easy to test.

export const STATUSES = ['placed','accepted','preparing','ready','picked_up','delivered','delivery_failed','cancelled','rejected'];

// who may move an order from one status to another
export const TRANSITIONS = {
  placed:    { accepted: ['merchant','admin'], rejected: ['merchant','admin'], cancelled: ['customer','admin'] },
  accepted:  { preparing: ['merchant','admin'], cancelled: ['admin'] },
  preparing: { ready: ['merchant','admin'], cancelled: ['admin'] },
  ready:     { picked_up: ['courier','admin'], cancelled: ['admin'] },
  picked_up: { delivered: ['courier','admin'], delivery_failed: ['courier','admin'] },
  delivered: {}, delivery_failed: {}, cancelled: {}, rejected: {},
};

// Piece/g/ml are sold in whole units; kg/l may be ordered in half-unit steps
// (e.g. 1.5kg) per SPEC_MULTISTORE.md, so the valid step depends on the
// product's unit rather than a single fixed rule.
export const FRACTIONAL_UNITS = ['kg', 'l'];
export function isValidQuantity(unit, quantity) {
  if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0) return false;
  if (FRACTIONAL_UNITS.includes(unit)) return Number.isInteger(quantity * 2);
  return Number.isInteger(quantity);
}

export function generateDeliveryCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

// After this many wrong attempts a courier is locked out of completing the
// order themselves; only an admin can resolve it from then on.
export const MAX_DELIVERY_CODE_ATTEMPTS = 5;

export function canTransition(from, to, role) {
  const allowed = TRANSITIONS[from]?.[to];
  return Boolean(allowed && allowed.includes(role));
}

export function haversineKm(aLat, aLng, bLat, bLng) {
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat), dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export const MAX_DELIVERY_KM = 8;

// Delivery fee in ILS: base 5 ₪ + 1.5 ₪/km, rounded to the nearest 0.50 ₪
// (half-shekel) so cash change stays simple. `*_cents` fields in this
// codebase hold ILS agorot (1/100 ₪), not euro/US cents — see server/src/palestine.js.
const BASE_FEE_AGOROT = 500; // 5 ₪
const PER_KM_AGOROT = 150; // 1.5 ₪ per km
export function deliveryFeeCents(km) {
  const raw = BASE_FEE_AGOROT + Math.round(km * PER_KM_AGOROT);
  return Math.round(raw / 50) * 50;
}

export function etaMinutes(prepMinutes, km) {
  return Math.round(prepMinutes + 5 + km * 4); // ~15 km/h urban courier
}

export function computeTotals(lines, km) {
  // Round each line to the nearest agora: quantity may be fractional (kg/l
  // items), but money fields must stay integer.
  const subtotal = lines.reduce((s, l) => s + Math.round(l.unit_price_cents * l.quantity), 0);
  const fee = deliveryFeeCents(km);
  return { subtotal_cents: subtotal, delivery_fee_cents: fee, total_cents: subtotal + fee };
}

// Load-aware dispatch (research/rewan.md #4): a courier already juggling more
// than this many open (non-terminal) orders is excluded from seeing new ones,
// so an idle courier gets first look instead of whoever happened to poll at
// the right moment.
export const MAX_ACTIVE_ORDERS_PER_COURIER = 1;

// Courier location pushes stop the instant the phone loses signal/battery, so
// a frozen last-known point can look live for a very long time unless the UI
// is told to treat it as stale after this long.
export const COURIER_LOCATION_STALE_MINUTES = 2;
export function isLocationStale(updatedAt, now = Date.now()) {
  if (!updatedAt) return true;
  const ts = Date.parse(`${updatedAt.replace(' ', 'T')}Z`);
  if (Number.isNaN(ts)) return true;
  return now - ts > COURIER_LOCATION_STALE_MINUTES * 60 * 1000;
}
