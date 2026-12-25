import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ApiError, Order, api, isStale, money } from '../../../lib/api';
import { useApi } from '../../../lib/hooks';
import { errText, useLang } from '../../../lib/i18n';
import { SUPPORT_WHATSAPP_NUMBER, openWhatsAppSupport } from '../../../lib/support';
import { Button, Card, ErrorText, Muted, Row, colors } from '../../../lib/ui';

const FLOW = ['placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered'];

export default function Tracking() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, reload } = useApi<{ order: Order }>(`/orders/${id}`, 5000); // polls every 5 s
  const { t } = useLang();
  const navigation = useNavigation();
  const [err, setErr] = useState<string | null>(null);
  const o = data?.order;
  useEffect(() => { navigation.setOptions({ title: o ? `${o.store.name} · #${o.id}` : t('tracking') }); }, [navigation, o, t]);
  if (!o) return null;
  const idx = FLOW.indexOf(o.status);
  const cancel = async () => {
    try { await api('POST', `/orders/${o.id}/status`, { status: 'cancelled' }); await reload(); } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Text style={{ fontSize: 22, fontWeight: '800' }}>{o.store.name} · #{o.id}</Text>
      <Text style={{ fontSize: 18, color: colors.gold, fontWeight: '800', marginVertical: 8 }}>{t('s_' + o.status)}</Text>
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
      <Card>
        {o.items.map((i) => (
          <View key={i.product_id}>
            <Row>
              <Text>{i.quantity} × {i.name}</Text>
              <Text>{money(i.unit_price_cents * i.quantity)}</Text>
            </Row>
            {i.options_snapshot?.map((opt) => <Muted key={opt.choice_id}>{opt.label}</Muted>)}
          </View>
        ))}
        <Muted>{t('delivery')}: {money(o.delivery_fee_cents)}</Muted>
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
