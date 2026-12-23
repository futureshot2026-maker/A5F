import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { ApiError, Product, StoreDetail, api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, ErrorText, Muted, Row, colors } from '../../lib/ui';

export default function MerchantProducts() {
  const { user } = useAuth();
  const { t } = useLang();
  const router = useRouter();
  const storeId = user?.store_id ?? user?.restaurant_id ?? null;
  const { data, reload } = useApi<StoreDetail>(storeId ? `/stores/${storeId}` : null);
  const [edits, setEdits] = useState<Record<number, { price: string; stock: string }>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setEdits((prev) => {
      const next = { ...prev };
      for (const p of data.products) {
        if (!next[p.id]) next[p.id] = { price: (p.price_cents / 100).toFixed(2), stock: p.stock_qty == null ? '' : String(p.stock_qty) };
      }
      return next;
    });
  }, [data]);

  const fail = (e: unknown) => setErr(errText(t, e instanceof ApiError ? e.code : 'unknown'));

  const toggleAvailable = async (p: Product, value: boolean) => {
    setErr(null); setBusyId(p.id);
    try { await api('PATCH', `/products/${p.id}`, { available: value }); await reload(); }
    catch (e) { fail(e); }
    setBusyId(null);
  };
  const saveEdit = async (p: Product) => {
    const e = edits[p.id];
    const priceCents = Math.round(parseFloat(e.price.replace(',', '.')) * 100);
    // API.md: stock_qty is an integer column, only tracked for 'piece'-unit products.
    const stockQty = p.unit !== 'piece' ? null : e.stock.trim() === '' ? null : Number(e.stock);
    if (!Number.isFinite(priceCents) || priceCents < 0) return setErr(errText(t, 'validation'));
    setErr(null); setBusyId(p.id);
    try { await api('PATCH', `/products/${p.id}`, { price_cents: priceCents, stock_qty: stockQty }); await reload(); }
    catch (err2) { fail(err2); }
    setBusyId(null);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <ErrorText text={err} />
      <Button title={`+ ${t('addProduct')}`} onPress={() => router.push('/(merchant)/product/new')} />
      <View style={{ height: 12 }} />
      {(data?.products ?? []).length === 0 ? <Muted>{t('noProducts')}</Muted> : null}
      {(data?.products ?? []).map((p) => {
        const e = edits[p.id] ?? { price: '', stock: '' };
        return (
          <Card key={p.id}>
            <Row>
              <Text style={{ fontWeight: '800' }}>{p.name}</Text>
              <Switch value={!!p.available} onValueChange={(v) => toggleAvailable(p, v)} disabled={busyId === p.id} accessibilityLabel={p.available ? t('productAvailable') : t('productUnavailable')} />
            </Row>
            <Muted>{t('unit_' + p.unit)}</Muted>
            <View style={{ height: 8 }} />
            <Row style={{ gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 12, color: colors.mute, marginBottom: 4 }}>{t('priceHint')}</Text>
                <TextInput value={e.price} onChangeText={(v) => setEdits((prev) => ({ ...prev, [p.id]: { ...prev[p.id], price: v } }))}
                  keyboardType="decimal-pad" style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 10 }} accessibilityLabel={t('price')} />
              </View>
              {p.unit === 'piece' ? (
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, color: colors.mute, marginBottom: 4 }}>{t('stock')}</Text>
                  <TextInput value={e.stock} onChangeText={(v) => setEdits((prev) => ({ ...prev, [p.id]: { ...prev[p.id], stock: v } }))}
                    placeholder={t('stockHint')} keyboardType="number-pad" style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 10 }} accessibilityLabel={t('stock')} />
                </View>
              ) : null}
            </Row>
            <View style={{ height: 8 }} />
            <Button title={t('save')} busy={busyId === p.id} onPress={() => saveEdit(p)} />
          </Card>
        );
      })}
    </ScrollView>
  );
}
