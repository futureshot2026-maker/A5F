import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ApiError, Order, ProductUnit, api, money } from '../../lib/api';
import { lineTotalCents, useCart } from '../../lib/cart';
import { FALLBACK, useLocation } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, Checkbox, ErrorText, Field, Muted, Row, Stepper, colors } from '../../lib/ui';

// Keep in sync with the store screen's bulkStep/bulkMax (API.md quantity rules).
const stepFor = (unit: ProductUnit) => (unit === 'piece' ? 1 : unit === 'kg' || unit === 'l' ? 0.5 : 50);
const maxFor = (unit: ProductUnit) => (unit === 'piece' ? 20 : unit === 'kg' || unit === 'l' ? 50 : 20000);

export default function Cart() {
  const cart = useCart(); const router = useRouter(); const { loc } = useLocation();
  const { t, isRTL } = useLang();
  const [line, setLine] = useState(''); const [notes, setNotes] = useState('');
  const [confirmAge, setConfirmAge] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (!cart.lines.length) return <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24 }}><Text>{t('emptyCart')}</Text></View>;

  const codLimit = cart.category?.cod_limit_cents ?? null;
  const overCodLimit = codLimit !== null && cart.subtotal > codLimit;
  const canSubstitute = cart.category?.allows_substitution === 1;
  const ageOk = !cart.hasAgeRestricted || confirmAge;

  const place = async () => {
    setBusy(true); setErr(null);
    try {
      const pos = loc ?? FALLBACK;
      // Card payments are off by default (feature flag) until a local gateway is
      // integrated — cash on delivery is the only method offered.
      const r = await api<{ order: Order }>('POST', '/orders', {
        store_id: cart.storeId,
        items: cart.lines.map((l) => ({ product_id: l.product.id, quantity: l.quantity, options: l.options.map((o) => o.choice_id) })),
        address: { line: line.trim(), lat: pos.lat, lng: pos.lng }, payment_method: 'cash', notes: notes.trim() || undefined,
        allow_substitution: canSubstitute ? cart.allowSubstitution : undefined,
        substitution_notes: canSubstitute && cart.allowSubstitution ? cart.substitutionNotes.trim() || undefined : undefined,
        confirm_age: cart.hasAgeRestricted ? true : undefined,
      });
      cart.clear();
      router.replace({ pathname: '/(customer)/order/[id]', params: { id: r.order.id } });
    } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusy(false);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: 22, fontWeight: '800', marginBottom: 8 }}>{cart.storeName}</Text>
      {cart.lines.map((l) => (
        <Card key={l.key}>
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontWeight: '700' }}>{l.product.name}</Text>
              {l.options.map((o) => <Muted key={o.choice_id}>{o.label}{o.price_delta_cents ? ` (+${money(o.price_delta_cents)})` : ''}</Muted>)}
              <Muted>{money(lineTotalCents(l))}</Muted>
            </View>
            {/* min=0: decrementing a cart line past its smallest step removes it, same as the old single "−" button. */}
            <Stepper value={l.quantity} step={stepFor(l.product.unit)} min={0} max={maxFor(l.product.unit)} onChange={(v) => cart.setQuantity(l.key, v)} />
          </Row>
        </Card>
      ))}
      <Muted>{t('subtotal')}: {money(cart.subtotal)}</Muted>
      <View style={{ height: 12 }} />
      <Field label={t('address')} value={line} onChangeText={setLine} />
      <Field label={t('notes')} value={notes} onChangeText={setNotes} />

      {canSubstitute && (
        <Card>
          <Checkbox label={t('allowSubstitution')} checked={cart.allowSubstitution} onPress={() => cart.setAllowSubstitution(!cart.allowSubstitution)} />
          {cart.allowSubstitution && <Field label={t('substitutionNotes')} value={cart.substitutionNotes} onChangeText={cart.setSubstitutionNotes} />}
        </Card>
      )}

      {cart.hasAgeRestricted && (
        <Card>
          <Checkbox label={t('confirmAge')} checked={confirmAge} onPress={() => setConfirmAge(!confirmAge)} />
        </Card>
      )}

      {overCodLimit && <Card style={{ borderColor: colors.danger }}><Text style={{ color: colors.danger, textAlign: isRTL ? 'right' : 'left' }}>{t('codLimitWarning')}</Text></Card>}

      <Card><Muted>{t('cashOnly')}</Muted></Card>
      <ErrorText text={err} />
      <Button title={t('placeOrder')} onPress={place} busy={busy} disabled={line.trim().length < 3 || !ageOk} />
    </ScrollView>
  );
}
