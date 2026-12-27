import { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { ApiError, StoreDetail, SubstitutionState, api, money } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Badge, Button, Card, Chip, ErrorText, Muted, Row, colors } from '../../lib/ui';

// GET /merchant/orders?status= is documented in API.md as returning the same
// Order shape used elsewhere, minus delivery_code (customer/admin only). API.md
// does not spell out whether a `customer` contact field is included for the
// merchant's "call customer" button (SPEC_MULTISTORE.md's "زر اتصال"); assumed
// here since a merchant otherwise has no way to reach the customer. Flag/adjust
// once the real server response lands (see TEAM_LOG.md).
// substitution_state/substitute_* (Wave 2, JWA-67): same fields orderView now
// returns to every role — order_items.id is included too, needed to target a
// specific line in propose-substitution below.
type MerchantOrder = {
  id: number; status: string; payment_method: string;
  subtotal_cents: number; delivery_fee_cents: number; total_cents: number;
  dest_line: string; notes: string | null; created_at: string; allow_substitution: 0 | 1;
  items: {
    id: number; product_id: number; name: string; unit_price_cents: number; quantity: number;
    substitution_state: SubstitutionState; substitute_name: string | null; substitute_price_delta_cents: number | null;
  }[];
  customer: { name: string; phone: string | null } | null;
};

const ACTIVE = ['placed', 'accepted', 'preparing', 'ready'];
// Mirrors server's SUBSTITUTABLE_ORDER_STATUSES (app.js) — proposing only makes
// sense once the merchant has started picking the order and before it's ready.
const SUBSTITUTABLE_STATUSES = ['accepted', 'preparing'];

export default function MerchantOrders() {
  const { t } = useLang();
  const { user } = useAuth();
  const storeId = user?.store_id ?? user?.restaurant_id ?? null;
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pickerItemId, setPickerItemId] = useState<number | null>(null);
  // Polling every 8s per SPEC_MULTISTORE.md (sound-less visual alert, not push).
  const { data, reload } = useApi<{ orders: MerchantOrder[] }>('/merchant/orders', 8000);
  // Own store's product catalogue, used as the pool of candidate substitutes
  // (same store only — the propose-substitution endpoint rejects any other store's product).
  const { data: storeData } = useApi<StoreDetail>(storeId ? `/stores/${storeId}` : null);
  const orders = (data?.orders ?? []).filter((o) => ACTIVE.includes(o.status));
  const newCount = orders.filter((o) => o.status === 'placed').length;

  const setStatus = async (id: number, status: string) => {
    setErr(null); setBusyId(id);
    try { await api('POST', `/orders/${id}/status`, { status }); await reload(); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusyId(null);
  };
  const callCustomer = (phone: string | null) => { if (phone) Linking.openURL(`tel:${phone}`); };
  const proposeSubstitution = async (orderId: number, itemId: number, substituteProductId: number) => {
    setErr(null); setBusyId(orderId);
    try {
      await api('POST', `/orders/${orderId}/items/${itemId}/propose-substitution`, { substitute_product_id: substituteProductId });
      setPickerItemId(null);
      await reload();
    } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusyId(null);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      {newCount > 0 ? (
        <Card style={{ backgroundColor: colors.gold, borderColor: colors.gold }}>
          <Text style={{ fontWeight: '800', color: '#fff' }}>🔔 {t('newOrder')} · {newCount}</Text>
        </Card>
      ) : null}
      <ErrorText text={err} />
      {orders.length === 0 ? <Muted>{t('noOrders')}</Muted> : null}
      {orders.map((o) => (
        <Card key={o.id} style={o.status === 'placed' ? { borderColor: colors.gold, borderWidth: 2 } : undefined}>
          <Row>
            <Text style={{ fontWeight: '800' }}>#{o.id} · {o.customer?.name ?? ''}</Text>
            <Text style={{ fontWeight: '700' }}>{money(o.total_cents)}</Text>
          </Row>
          <Muted>{t('s_' + o.status)} · {o.dest_line}</Muted>
          {o.items.map((it) => {
            const canPropose = !!o.allow_substitution && SUBSTITUTABLE_STATUSES.includes(o.status) && it.substitution_state !== 'accepted' && it.substitution_state !== 'proposed';
            const candidates = (storeData?.products ?? []).filter((p) => p.available && p.id !== it.product_id);
            return (
              <View key={it.id}>
                <Muted>{it.quantity}× {it.name}</Muted>
                {it.substitution_state === 'proposed' ? <Badge tone="gold" text={`${t('substitutionAwaitingCustomer')}: ${it.substitute_name ?? ''}`} /> : null}
                {it.substitution_state === 'accepted' ? <Muted>{t('substitutionAcceptedNote')}</Muted> : null}
                {it.substitution_state === 'rejected' ? <Muted>{t('substitutionRejectedNote')}</Muted> : null}
                {canPropose ? (
                  <View>
                    <Button kind="ghost" title={t('proposeSubstitution')} busy={busyId === o.id} onPress={() => setPickerItemId(pickerItemId === it.id ? null : it.id)} />
                    {pickerItemId === it.id ? (
                      <View style={{ marginTop: 4, marginBottom: 8 }}>
                        <Muted>{t('chooseSubstituteProduct')}</Muted>
                        <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-start' }}>
                          {candidates.length === 0 ? <Muted>{t('noSubstituteProducts')}</Muted> : null}
                          {candidates.map((p) => (
                            <Chip key={p.id} label={`${p.name} · ${money(p.price_cents)}`} selected={false} onPress={() => proposeSubstitution(o.id, it.id, p.id)} />
                          ))}
                        </Row>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
          {o.notes ? <Muted>{o.notes}</Muted> : null}
          <View style={{ height: 8 }} />
          <Row style={{ justifyContent: 'flex-start', gap: 8 }}>
            {o.customer?.phone ? <Button kind="ghost" title={`📞 ${t('callCustomer')}`} onPress={() => callCustomer(o.customer!.phone)} /> : null}
          </Row>
          <View style={{ height: 8 }} />
          {o.status === 'placed' && (
            <Row style={{ gap: 8 }}>
              <Button style={{ flex: 1 }} title={t('reject')} kind="danger" busy={busyId === o.id} onPress={() => setStatus(o.id, 'rejected')} />
              <Button style={{ flex: 1 }} title={t('accept')} busy={busyId === o.id} onPress={() => setStatus(o.id, 'accepted')} />
            </Row>
          )}
          {o.status === 'accepted' && <Button title={t('startPreparing')} busy={busyId === o.id} onPress={() => setStatus(o.id, 'preparing')} />}
          {o.status === 'preparing' && <Button title={t('markReady')} busy={busyId === o.id} onPress={() => setStatus(o.id, 'ready')} />}
          {o.status === 'ready' && <Muted>{t('s_ready')}…</Muted>}
        </Card>
      ))}
    </ScrollView>
  );
}
