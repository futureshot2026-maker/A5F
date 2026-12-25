// Arabic-dialect-tolerant search normalization (JWA-61). Palestinian users
// routinely type the same word several different ways — dropping the hamza
// (احمد vs أحمد), alef-maqsura vs yaa (مصطفى vs مصطفي), taa marbuta vs haa
// (صيدليه vs صيدلية), or with diacritics attached from a pasted text. This
// folds all of those variants to one canonical form, the same algorithm used
// by Lucene's ArabicNormalizer, so the mobile app can match a search query
// against data that was typed in a different (but equally valid) spelling.
const ARABIC_DIACRITICS = /[ً-ْٰـ]/g; // harakat, sukun, superscript alef, tatweel

// Diacritics are never meaningful in a store/product name — stripping them from
// a typed query is always safe (can only widen matches, never narrows them away
// from data that, by construction, never contains them). Used before sending a
// query to the server's plain substring search (server/src/app.js GET /search),
// which has no normalization of its own.
export function stripDiacritics(text: string): string {
  return text.normalize('NFKC').replace(ARABIC_DIACRITICS, '').replace(/\s+/g, ' ').trim();
}

// Full fold (hamza/alef-maqsura/taa-marbuta variants) on top of stripDiacritics.
// This is *lossy* in one direction: it is only safe to compare two strings that
// have BOTH been run through this function (e.g. a typed query against an
// already-loaded record's name on this device) — it must not be sent as-is to
// the server's raw substring search, since that could fold a query away from a
// correctly-spelled stored name it would otherwise have matched exactly.
export function normalizeArabic(text: string): string {
  return stripDiacritics(text)
    .replace(/[آأإٱ]/g, 'ا') // آ أ إ ٱ -> ا
    .replace(/ى/g, 'ي') // ى -> ي
    .replace(/ة/g, 'ه') // ة -> ه
    .toLowerCase();
}
