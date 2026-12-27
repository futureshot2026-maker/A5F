// Mirrors server/src/palestine.js CITIES (id + center point only), so the
// courier app can tag a road report with the nearest served city without a
// network round trip. Keep in sync if cities are added/moved server-side.
const CITIES: { id: string; lat: number; lng: number }[] = [
  { id: 'ramallah', lat: 31.9038, lng: 35.2034 },
  { id: 'nablus', lat: 32.2211, lng: 35.2544 },
  { id: 'bethlehem', lat: 31.7054, lng: 35.2024 },
  { id: 'hebron', lat: 31.5326, lng: 35.0998 },
  { id: 'jenin', lat: 32.4611, lng: 35.3008 },
  { id: 'tulkarm', lat: 32.3104, lng: 35.0286 },
  { id: 'qalqilya', lat: 32.1894, lng: 34.9706 },
  { id: 'jericho', lat: 31.8667, lng: 35.4500 },
  { id: 'gaza', lat: 31.5017, lng: 34.4668 },
];

const haversineKm = (aLat: number, aLng: number, bLat: number, bLng: number) => {
  const r = (d: number) => (d * Math.PI) / 180, R = 6371;
  const dLat = r(bLat - aLat), dLng = r(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(aLat)) * Math.cos(r(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

export function nearestCityId(lat: number, lng: number): string {
  let best = CITIES[0], bestKm = Infinity;
  for (const c of CITIES) { const k = haversineKm(lat, lng, c.lat, c.lng); if (k < bestKm) { bestKm = k; best = c; } }
  return best.id;
}
