import { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { ApiError, api, money } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, ErrorText, Muted, Row, colors } from '../../lib/ui';

// GET /merchant/orders?status= is documented in API.md as returning the same
// Order shape used elsewhere, minus delivery_code (customer/admin only). API.md
// does not spell out whether a `customer` contact field is included for the
// merchant's "call customer" button (SPEC_MULTISTORE.md's "زر اتصال"); assumed
// here since a merchant otherwise has no way to reach the customer. Flag/adjust
// once the real server response lands (see TEAM_LOG.md).
type MerchantOrder = {
  id: number; status: string; payment_method: string;
  subtotal_cents: number; delivery_fee_cents: number; total_cents: number;
  dest_line: string; notes: string | null; created_at: string;
  items: { name: string; unit_price_cents: number; quantity: number }[];
  customer: { name: string; phone: string | null } | null;
};

const ACTIVE = ['placed', 'accepted', 'preparing', 'ready'];

export default function MerchantOrders() {
  const { t } = useLang();
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  // Polling every 8s per SPEC_MULTISTORE.md (sound-less visual alert, not push).
  const { data, reload } = useApi<{ orders: MerchantOrder[] }>('/merchant/orders', 8000);
  const orders = (data?.orders ?? []).filter((o) => ACTIVE.includes(o.status));
  const newCount = orders.filter((o) => o.status === 'placed').length;

  const setStatus = async (id: number, status: string) => {
    setErr(null); setBusyId(id);
    try { await api('POST', `/orders/${id}/status`, { status }); await reload(); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusyId(null);
  };
  const callCustomer = (phone: string | null) => { if (phone) Linking.openURL(`tel:${phone}`); };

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
          {o.items.map((it, i) => <Muted key={i}>{it.quantity}× {it.name}</Muted>)}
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
