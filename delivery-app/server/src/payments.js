// Payment provider abstraction. Only "cash" and a mock card provider exist.
// To go live, implement a Stripe provider with the same interface
// (createCharge) and select it with PAYMENT_PROVIDER=stripe.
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
    if (process.env.NODE_ENV === 'production' && !process.env.PAYMENT_PROVIDER) {
      return { ok: false, reason: 'card_payments_not_configured' };
    }
    const r = await mockCardProvider.createCharge({ amountCents, token });
    return r.ok ? { ok: true, status: 'paid', reference: r.reference } : r;
  }
  return { ok: false, reason: 'unknown_method' };
}
