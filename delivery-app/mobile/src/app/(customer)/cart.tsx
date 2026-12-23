import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ApiError, Order, api, money } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { FALLBACK, useLocation } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, ErrorText, Field, Muted, Row, colors } from '../../lib/ui';

export default function Cart() {
  const cart = useCart(); const router = useRouter(); const { loc } = useLocation();
  const { t } = useLang();
  const [line, setLine] = useState(''); const [notes, setNotes] = useState('');
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (!cart.lines.length) return <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24 }}><Text>{t('emptyCart')}</Text></View>;
  const place = async () => {
    setBusy(true); setErr(null);
    try {
      const pos = loc ?? FALLBACK;
      // Card payments are off by default (feature flag) until a local gateway is
      // integrated — cash on delivery is the only method offered.
      const r = await api<{ order: Order }>('POST', '/orders', {
        restaurant_id: cart.restaurantId, items: cart.lines.map((l) => ({ menu_item_id: l.item.id, quantity: l.quantity })),
        address: { line: line.trim(), lat: pos.lat, lng: pos.lng }, payment_method: 'cash', notes: notes.trim() || undefined,
      });
      cart.clear();
      router.replace({ pathname: '/(customer)/order/[id]', params: { id: r.order.id } });
    } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusy(false);
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: 22, fontWeight: '800', marginBottom: 8 }}>{cart.restaurantName}</Text>
      {cart.lines.map((l) => (
        <Card key={l.item.id}><Row>
          <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{l.quantity} × {l.item.name}</Text><Muted>{money(l.item.price_cents * l.quantity)}</Muted></View>
          <Button title="−" kind="ghost" onPress={() => cart.dec(l.item.id)} />
        </Row></Card>
      ))}
      <Muted>{t('subtotal')}: {money(cart.subtotal)}</Muted>
      <View style={{ height: 12 }} />
      <Field label={t('address')} value={line} onChangeText={setLine} />
      <Field label={t('notes')} value={notes} onChangeText={setNotes} />
      <Card><Muted>{t('cashOnly')}</Muted></Card>
      <ErrorText text={err} />
      <Button title={t('placeOrder')} onPress={place} busy={busy} disabled={line.trim().length < 3} />
    </ScrollView>
  );
}
