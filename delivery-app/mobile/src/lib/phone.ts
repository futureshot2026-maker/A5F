// Mirrors server/src/palestine.js PS_PHONE_RE: 9 digits starting with 5, dialed
// internationally as +970 or +972 (both networks accept either country code).
const PS_PHONE_RE = /^\+(970|972)5\d{8}$/;

export const normalizePhone = (raw: string) => raw.trim().replace(/[\s-]/g, '');
export const isPalestinianPhone = (raw: string) => PS_PHONE_RE.test(normalizePhone(raw));
