import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useAuth } from '../../../lib/auth';
import { ApiError, api } from '../../../lib/api';
import { errText, useLang } from '../../../lib/i18n';
import { Button, Card, ErrorText, Field, H1, colors } from '../../../lib/ui';

const UNITS = ['piece', 'kg', 'g', 'l', 'ml'] as const;

export default function NewProduct() {
  const { user } = useAuth();
  const { t } = useLang();
  const router = useRouter();
  const storeId = user?.store_id ?? user?.restaurant_id ?? null;
  const [name, setName] = useState('');
  const [section, setSection] = useState('');
  const [price, setPrice] = useState('');
  const [stock, setStock] = useState('');
  const [unit, setUnit] = useState<(typeof UNITS)[number]>('piece');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const priceCents = Math.round(parseFloat(price.replace(',', '.')) * 100);
  const valid = storeId != null && name.trim().length > 0 && Number.isFinite(priceCents) && priceCents >= 0;
  // API.md: stock_qty is an integer column, so only 'piece'-unit products are stock-tracked;
  // kg/g/l/ml products are seeded with stock_qty: null (partial-unit decrement is undefined).
  const stockTracked = unit === 'piece';

  const submit = async () => {
    if (!valid) return;
    setBusy(true); setErr(null);
    try {
      // server/src/app.js productCreateSchema: stock_qty is `.optional()`, not `.nullable()` —
      // the key must be omitted (not null) when the product isn't stock-tracked.
      const body: Record<string, unknown> = { name: name.trim(), category: section.trim() || t('sectionDefault'), price_cents: priceCents, unit };
      if (stockTracked && stock.trim() !== '') body.stock_qty = Number(stock);
      await api('POST', `/stores/${storeId}/products`, body);
      router.back();
    } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusy(false);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
      <H1>{t('addProduct')}</H1>
      <Field label={t('productName')} value={name} onChangeText={setName} />
      <Field label={t('productSection')} value={section} onChangeText={setSection} hint={t('productSectionHint')} />
      <Field label={t('priceHint')} value={price} onChangeText={setPrice} keyboardType="decimal-pad" />
      <Card>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {UNITS.map((u) => (
            <Button key={u} kind={unit === u ? 'primary' : 'ghost'} title={t('unit_' + u)} onPress={() => setUnit(u)} />
          ))}
        </View>
      </Card>
      {stockTracked && <Field label={t('stock')} value={stock} onChangeText={setStock} keyboardType="number-pad" hint={t('stockHint')} />}
      <ErrorText text={err} />
      <Button title={t('save')} onPress={submit} busy={busy} disabled={!valid} />
    </ScrollView>
  );
}
