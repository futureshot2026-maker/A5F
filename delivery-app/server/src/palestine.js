// Palestine-specific domain data: currency, cities, phone format.
// Money fields across the codebase are integers named `*_cents`. For this app
// the unit is the smallest ILS subunit (1/100 of a shekel, i.e. "agora").
// We keep the `_cents` column/field names (no DB migration churn) but every
// amount is ILS agorot, not euro/US cents. ILS_SYMBOL below is the only
// currency displayed to users.
export const CURRENCY = 'ILS';
export const ILS_SYMBOL = '₪'; // ₪

// Cities served, with an approximate center point used only for demo seed
// data and documentation; delivery eligibility is NOT limited to this list,
// it is governed by PALESTINE_BBOX + the per-restaurant max delivery radius.
export const CITIES = [
  { id: 'ramallah', name_ar: 'رام الله والبيرة', name_en: 'Ramallah/Al-Bireh', lat: 31.9038, lng: 35.2034 },
  { id: 'nablus', name_ar: 'نابلس', name_en: 'Nablus', lat: 32.2211, lng: 35.2544 },
  { id: 'bethlehem', name_ar: 'بيت لحم', name_en: 'Bethlehem', lat: 31.7054, lng: 35.2024 },
  { id: 'hebron', name_ar: 'الخليل', name_en: 'Hebron', lat: 31.5326, lng: 35.0998 },
  { id: 'jenin', name_ar: 'جنين', name_en: 'Jenin', lat: 32.4611, lng: 35.3008 },
  { id: 'tulkarm', name_ar: 'طولكرم', name_en: 'Tulkarm', lat: 32.3104, lng: 35.0286 },
  { id: 'qalqilya', name_ar: 'قلقيلية', name_en: 'Qalqilya', lat: 32.1894, lng: 34.9706 },
  { id: 'jericho', name_ar: 'أريحا', name_en: 'Jericho', lat: 31.8667, lng: 35.4500 },
  { id: 'gaza', name_ar: 'مدينة غزة', name_en: 'Gaza City', lat: 31.5017, lng: 34.4668 },
];

export const CITY_IDS = CITIES.map((c) => c.id);

// Bounding box covering the West Bank + Gaza Strip, used as a coarse sanity
// check that a lat/lng pair plausibly lies inside Palestine. This is
// deliberately a rectangle (not a precise border polygon) — good enough to
// reject obviously-wrong coordinates (e.g. another country) without needing
// a GIS library; do not treat it as an authoritative border.
export const PALESTINE_BBOX = { minLat: 31.16, maxLat: 32.65, minLng: 34.20, maxLng: 35.60 };

export function isInPalestine(lat, lng) {
  return (
    lat >= PALESTINE_BBOX.minLat && lat <= PALESTINE_BBOX.maxLat &&
    lng >= PALESTINE_BBOX.minLng && lng <= PALESTINE_BBOX.maxLng
  );
}

// Palestinian mobile numbers: 9 digits starting with 5 (e.g. 5XXXXXXXX),
// dialed internationally as +970 or +972 (both networks accept either
// country code in practice). Landlines/other formats are out of scope.
export const PS_PHONE_RE = /^\+(970|972)5\d{8}$/;

export function isPalestinianPhone(phone) {
  return typeof phone === 'string' && PS_PHONE_RE.test(phone);
}

// Card payments are OFF by default (cash on delivery only) until a local
// payment gateway is integrated — see server/src/payments.js. Set
// CARD_PAYMENTS_ENABLED=true to turn the feature flag on (e.g. for testing
// a gateway integration); absent/any other value keeps it disabled.
export const CARD_PAYMENTS_ENABLED = process.env.CARD_PAYMENTS_ENABLED === 'true';
