import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ApiError, Order, api, isStale, money } from '../../../lib/api';
import { useApi } from '../../../lib/hooks';
import { errText, etaReasonText, useLang } from '../../../lib/i18n';
import { SUPPORT_WHATSAPP_NUMBER, openWhatsAppSupport } from '../../../lib/support';
import { Button, Card, ErrorText, Muted, Row, colors } from '../../../lib/ui';

const FLOW = ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered'];

export default function Tracking() {
  // etaReason/etaMinutes only arrive here once, forwarded from cart.tsx's POST
  // /orders response at the moment the order was placed (GET /orders/:id never
  // returns them — see API.md) — so this is a one-time snapshot, not live data.
  const { id, etaReason } = useLocalSearchParams<{ id: string; etaMinutes?: string; etaReason?: string }>();
  const { data, reload } = useApi<{ order: Order }>(`/orders/${id}`, 5000); // polls every 5 s
  const { t } = useLang();
  const navigation = useNavigation();
  const [err, setErr] = useState<string | null>(null);
  const [respondingItemId, setRespondingItemId] = useState<number | null>(null);
  const o = data?.order;
  useEffect(() => { navigation.setOptions({ title: o ? `${o.store.name} · #${o.id}` : t('tracking') }); }, [navigation, o, t]);
  if (!o) return null;
  const idx = FLOW.indexOf(o.status);
  const cancel = async () => {
    try { await api('POST', `/orders/${o.id}/status`, { status: 'cancelled' }); await reload(); } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
  };
  const respondToSubstitution = async (itemId: number, decision: 'accept' | 'reject') => {
    setErr(null); setRespondingItemId(itemId);
    try { await api('POST', `/orders/${o.id}/items/${itemId}/substitution-response`, { decision }); await reload(); }
    catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setRespondingItemId(null);
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ fontSize: 22, fontWeight: '800' }}>{o.store.name} · #{o.id}</Text>
      <Text style={{ fontSize: 18, color: colors.gold, fontWeight: '800', marginVertical: 8 }}>{t('s_' + o.status)}</Text>
      {etaReason ? <Text style={{ color: colors.gold, fontSize: 13, marginBottom: 8 }}>{etaReasonText(t, etaReason)}</Text> : null}
      {o.delivery_code ? (
        <Card style={{ borderColor: colors.gold, alignItems: 'center' }}>
          <Muted>{t('deliveryCode')}</Muted>
          <Text style={{ fontSize: 32, fontWeight: '800', letterSpacing: 8, color: colors.ink, marginVertical: 4 }}>{o.delivery_code}</Text>
          <Muted>{t('deliveryCodeHint')}</Muted>
        </Card>
      ) : null}
      <Card>
        {FLOW.map((s, i) => (
          <Row key={s} style={{ marginVertical: 3, justifyContent: 'flex-start', gap: 8 }}>
            <Text style={{ color: i <= idx ? colors.ok : colors.line, fontSize: 18 }}>●</Text>
            <Text style={{ fontWeight: i === idx ? '800' : '400', color: i <= idx ? colors.ink : colors.mute }}>{t('s_' + s)}</Text>
          </Row>
        ))}
      </Card>
      {o.courier && (
        <Card>
          <Text style={{ fontWeight: '700' }}>{t('courier')}: {o.courier.name}</Text>
          {o.courier.location && (
            o.status !== 'delivered' && isStale(o.courier.location.updated_at) ? (
              <Text style={{ color: colors.danger, fontSize: 13, marginTop: 2 }}>{t('locationStale')}</Text>
            ) : (
              <Muted>{o.courier.location.lat.toFixed(4)}, {o.courier.location.lng.toFixed(4)}</Muted>
            )
          )}
        </Card>
      )}
      {o.items.filter((i) => i.substitution_state === 'proposed').map((i) => (
        <Card key={i.id} style={{ borderColor: colors.gold }}>
          <Text style={{ fontWeight: '700', color: colors.gold }}>{t('substitutionProposedTitle')}</Text>
          <Text style={{ marginTop: 4 }}>{t('substitutionProposedBody').replace('{original}', i.name).replace('{substitute}', i.substitute_name ?? '')}</Text>
          <Muted>
            {(i.substitute_price_delta_cents ?? 0) === 0
              ? t('substitutionNoPriceChange')
              : (i.substitute_price_delta_cents ?? 0) > 0
                ? `${t('substitutionPriceIncrease')} ${money(i.substitute_price_delta_cents ?? 0)}`
                : `${t('substitutionPriceDecrease')} ${money(Math.abs(i.substitute_price_delta_cents ?? 0))}`}
          </Muted>
          <Row style={{ gap: 8, marginTop: 10 }}>
            <Button title={t('accept')} onPress={() => respondToSubstitution(i.id, 'accept')} busy={respondingItemId === i.id} disabled={respondingItemId !== null} />
            <Button kind="ghost" title={t('reject')} onPress={() => respondToSubstitution(i.id, 'reject')} busy={respondingItemId === i.id} disabled={respondingItemId !== null} />
          </Row>
        </Card>
      ))}
      <Card>
        {o.items.map((i) => (
          <View key={i.product_id}>
            <Row>
              <Text>{i.quantity} × {i.name}</Text>
              <Text>{money(i.unit_price_cents * i.quantity)}</Text>
            </Row>
            {i.options_snapshot?.map((opt) => <Muted key={opt.choice_id}>{opt.label}</Muted>)}
            {i.substitution_state === 'accepted' && <Muted>{t('substitutionAcceptedNote')}</Muted>}
            {i.substitution_state === 'rejected' && <Muted>{t('substitutionRejectedNote')}</Muted>}
          </View>
        ))}
        <Muted>{t('delivery')}: {money(o.delivery_fee_cents)}</Muted>
        {o.loyalty_discount_cents > 0 ? <Muted>{t('loyaltyDiscountApplied')}: -{money(o.loyalty_discount_cents)}</Muted> : null}
        <Text style={{ fontWeight: '800', marginTop: 6 }}>{t('total')}: {money(o.total_cents)}</Text>
      </Card>
      <ErrorText text={err} />
      {o.status === 'placed' && <Button kind="danger" title={t('cancel')} onPress={cancel} />}
      {SUPPORT_WHATSAPP_NUMBER ? (
        <Button kind="ghost" title={t('supportWhatsappButton')} onPress={() => openWhatsAppSupport(`${t('appName')} #${o.id}`)} />
      ) : null}
    </ScrollView>
  );
}
