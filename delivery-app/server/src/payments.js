// Payment provider abstraction. Only "cash" and a mock card provider exist.
// To go live, implement a local-gateway provider with the same interface
// (createCharge) and select it with PAYMENT_PROVIDER. Stripe is not
// generally available for Palestinian merchants — do not wire it up here.
//
// Card payments are a feature flag, OFF by default: at launch cash on
// delivery is the only real method. See CARD_PAYMENTS_ENABLED in
// server/src/palestine.js.
import { CARD_PAYMENTS_ENABLED } from './palestine.js';

export const mockCardProvider = {
  name: 'mock',
  async createCharge({ amountCents, token }) {
    if (token === 'tok_fail') return { ok: false, reason: 'card_declined' };
    return { ok: true, reference: `mock_${Date.now()}_${amountCents}` };
  },
};

export async function charge(method, amountCents, token) {
  if (method === 'cash') return { ok: true, status: 'pending_cash' };
  if (method === 'card') {
    if (!CARD_PAYMENTS_ENABLED) return { ok: false, reason: 'card_payments_disabled' };
    if (process.env.NODE_ENV === 'production' && !process.env.PAYMENT_PROVIDER) {
      return { ok: false, reason: 'card_payments_not_configured' };
    }
    const r = await mockCardProvider.createCharge({ amountCents, token });
    return r.ok ? { ok: true, status: 'paid', reference: r.reference } : r;
  }
  return { ok: false, reason: 'unknown_method' };
}
