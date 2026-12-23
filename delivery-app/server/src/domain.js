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

// base 1.50 EUR + 0.50 EUR per km, rounded to 10 cents
export function deliveryFeeCents(km) {
  const raw = 150 + Math.round(km * 50);
  return Math.round(raw / 10) * 10;
}

export function etaMinutes(prepMinutes, km) {
  return Math.round(prepMinutes + 5 + km * 4); // ~15 km/h urban courier
}

export function computeTotals(lines, km) {
  const subtotal = lines.reduce((s, l) => s + l.unit_price_cents * l.quantity, 0);
  const fee = deliveryFeeCents(km);
  return { subtotal_cents: subtotal, delivery_fee_cents: fee, total_cents: subtotal + fee };
}
