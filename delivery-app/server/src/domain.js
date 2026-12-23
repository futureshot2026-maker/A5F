// Pure business rules (no I/O) so they are easy to test.

export const STATUSES = ['placed','accepted','preparing','ready','picked_up','delivered','cancelled','rejected'];

// who may move an order from one status to another
export const TRANSITIONS = {
  placed:    { accepted: ['restaurant','admin'], rejected: ['restaurant','admin'], cancelled: ['customer','admin'] },
  accepted:  { preparing: ['restaurant','admin'], cancelled: ['admin'] },
  preparing: { ready: ['restaurant','admin'], cancelled: ['admin'] },
  ready:     { picked_up: ['courier','admin'], cancelled: ['admin'] },
  picked_up: { delivered: ['courier','admin'] },
  delivered: {}, cancelled: {}, rejected: {},
};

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
  const subtotal = lines.reduce((s, l) => s + l.unit_price_cents * l.quantity, 0);
  const fee = deliveryFeeCents(km);
  return { subtotal_cents: subtotal, delivery_fee_cents: fee, total_cents: subtotal + fee };
}
