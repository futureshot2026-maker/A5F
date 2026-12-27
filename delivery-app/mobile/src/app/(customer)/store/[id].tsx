import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Modal, ScrollView, SectionList, Text, View } from 'react-native';
import { OrderItemOption, Product, ProductOptionGroup, ProductUnit, StampProgress, StoreDetail, money } from '../../../lib/api';
import { useCart } from '../../../lib/cart';
import { useApi, useCategories } from '../../../lib/hooks';
import { errText, etaReasonText, useLang } from '../../../lib/i18n';
import { Badge, Button, Card, Chip, GlyphBadge, Muted, Row, Stepper, colors } from '../../../lib/ui';

// API.md quantity rules: kg/l order fractionally in 0.5 steps (max 50); piece is
// whole numbers (max 20, stock-tracked); g/ml are whole numbers (max 20000, not
// stock-tracked) — stepped in 50s here since 1-at-a-time clicks to reach e.g. 250g
// would be unusable.
const isBulk = (unit: ProductUnit) => unit !== 'piece';
const bulkStep = (unit: ProductUnit) => (unit === 'kg' || unit === 'l' ? 0.5 : 50);
const bulkMax = (unit: ProductUnit) => (unit === 'kg' || unit === 'l' ? 50 : unit === 'piece' ? 20 : 20000);

export default function StoreScreen() {
  // etaMinutes/etaReason are forwarded from the store list/category screen's
  // GET /stores?lat=&lng= call (the only endpoint that computes them) — GET
  // /stores/:id itself takes no lat/lng, so this page has no way to compute its
  // own eta_reason and relies on whatever the customer already saw on the list.
  const { id, etaReason } = useLocalSearchParams<{ id: string; etaMinutes?: string; etaReason?: string }>();
  const { data, error } = useApi<StoreDetail>(`/stores/${id}`);
  const cart = useCart();
  const categories = useCategories();
  const { t, isRTL } = useLang();
  const navigation = useNavigation();
  const [sheetProduct, setSheetProduct] = useState<Product | null>(null);
  const [selected, setSelected] = useState<Record<number, number[]>>({});
  const [bulkQty, setBulkQty] = useState<Record<number, number>>({});

  useEffect(() => { navigation.setOptions({ title: data?.store.name ?? '' }); }, [navigation, data?.store.name]);

  // GET /me/stamps (Wave 3): only this store's entry is needed here, but the
  // endpoint has no per-store filter, so we fetch the full list and look up ours.
  const stampsPath = data?.store.stamp_goal != null ? '/me/stamps' : null;
  const { data: stampsData } = useApi<{ stamps: StampProgress[] }>(stampsPath);

  if (error) return <Text style={{ padding: 16, color: colors.danger }}>{errText(t, error)}</Text>;
  if (!data) return null;
  const myStamps = stampsData?.stamps.find((s) => s.store_id === data.store.id);

  // GET /stores/:id embeds category_info on the store (app.js). Fall back to the cached
  // /categories list (keyed by the store's category slug) anyway, so substitution/COD-limit/age
  // logic below stays correct even if a future server change ever stops sending it.
  const storeCategoryMeta = data.store.category_info ?? categories?.find((c) => c.slug === data.store.category);
  const storeClosed = !data.store.is_open;

  const addProduct = (product: Product, quantity: number, options: OrderItemOption[]) => {
    const doAdd = (switchFirst: boolean) => {
      if (switchFirst) cart.switchStoreAndAdd(product, data.store.id, data.store.name, storeCategoryMeta, options, quantity);
      else cart.addToCurrentStore(product, data.store.id, data.store.name, storeCategoryMeta, options, quantity);
    };
    if (cart.wouldSwitchStore(data.store.id)) {
      Alert.alert(t('switchStoreTitle'), t('switchStoreBody'), [
        { text: t('switchStoreCancel'), style: 'cancel' },
        { text: t('switchStoreConfirm'), style: 'destructive', onPress: () => doAdd(true) },
      ]);
    } else doAdd(false);
  };

  const toggleChoice = (group: ProductOptionGroup, choiceId: number) => {
    setSelected((prev) => {
      const cur = prev[group.id] ?? [];
      const isSel = cur.includes(choiceId);
      let next: number[];
      if (group.max_choices === 1) next = isSel ? [] : [choiceId];
      else if (isSel) next = cur.filter((c) => c !== choiceId);
      else if (cur.length < group.max_choices) next = [...cur, choiceId];
      else next = cur;
      return { ...prev, [group.id]: next };
    });
  };

  const openSheet = (product: Product) => { setSheetProduct(product); setSelected({}); };
  const sheetValid = !sheetProduct?.options?.length || sheetProduct.options.every((g) => (selected[g.id]?.length ?? 0) >= g.min_choices);
  const sheetOptions: OrderItemOption[] = (sheetProduct?.options ?? []).flatMap((g) => (selected[g.id] ?? []).map((cid) => {
    const choice = g.choices.find((c) => c.id === cid)!;
    return { choice_id: choice.id, label: choice.label, price_delta_cents: choice.price_delta_cents };
  }));
  const sheetTotal = (sheetProduct?.price_cents ?? 0) + sheetOptions.reduce((s, o) => s + o.price_delta_cents, 0);

  const sections = Object.entries(
    data.products.reduce<Record<string, Product[]>>((acc, p) => ((acc[p.category] ??= []).push(p), acc), {})
  ).map(([title, d]) => ({ title, data: d }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      <Row style={{ justifyContent: 'flex-start', gap: 12, marginBottom: 4 }}>
        <GlyphBadge glyph={storeCategoryMeta?.icon ?? '🏬'} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 22, fontWeight: '800' }}>{data.store.name}</Text>
          <Muted>{data.store.address}</Muted>
          {data.store.verified === 1 || data.store.price_match_pledge === 1 ? (
            <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {data.store.verified === 1 ? <Badge text={t('verifiedBadge')} tone="ok" /> : null}
              {data.store.price_match_pledge === 1 ? <Badge text={t('priceMatchPledgeBadge')} tone="gold" /> : null}
            </View>
          ) : null}
        </View>
      </Row>
      {storeClosed && <Text style={{ color: colors.danger, marginTop: 6 }}>{t('closed')}</Text>}
      {etaReason ? <Text style={{ color: colors.gold, fontSize: 13, marginTop: 6 }}>{etaReasonText(t, etaReason)}</Text> : null}
      {data.store.stamp_goal != null ? (
        <Card style={{ borderColor: colors.gold }}>
          <Text style={{ fontWeight: '700' }}>{t('stampCardTitle')}</Text>
          <Text style={{ marginTop: 4 }}>{t('stampProgressCount').replace('{count}', String(myStamps?.count ?? 0)).replace('{goal}', String(data.store.stamp_goal))}</Text>
          {(myStamps?.count ?? 0) >= data.store.stamp_goal ? (
            <Text style={{ color: colors.ok, fontWeight: '700', marginTop: 4 }}>{t('stampProgressReached')}</Text>
          ) : (
            <Muted>{t('stampProgressReward').replace('{goal}', String(data.store.stamp_goal)).replace('{reward}', money(data.store.stamp_reward_cents ?? 0))}</Muted>
          )}
        </Card>
      ) : null}
      <SectionList
        sections={sections}
        keyExtractor={(p) => String(p.id)}
        renderSectionHeader={({ section }) => <Text style={{ fontWeight: '800', marginTop: 16, marginBottom: 8 }}>{section.title}</Text>}
        renderItem={({ item: p }) => {
          const outOfStock = !p.available || (p.stock_qty !== null && p.stock_qty <= 0);
          const lowStock = !outOfStock && p.stock_qty !== null && p.stock_qty <= 5;
          const disabled = storeClosed || outOfStock || p.requires_prescription === 1;
          const unitLabel = p.unit !== 'piece' ? ` / ${t('unit_' + p.unit)}` : '';
          return (
            <Card>
              <Row style={{ alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700' }}>{p.name}</Text>
                  {p.description ? <Muted>{p.description}</Muted> : null}
                  <Text style={{ marginTop: 4 }}>{money(p.price_cents)}{unitLabel}</Text>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: 6, marginTop: 6 }}>
                    {outOfStock ? <Badge text={t('outOfStock')} tone="danger" /> : lowStock ? <Badge text={isRTL ? `${t('left')} ${p.stock_qty}` : `${p.stock_qty} ${t('left')}`} tone="gold" /> : null}
                  </View>
                  {p.requires_prescription === 1 ? <Muted>{t('prescriptionRequired')}</Muted> : null}
                </View>
                {!p.requires_prescription && isBulk(p.unit) ? (
                  <View style={{ alignItems: 'flex-end', gap: 8 }}>
                    <Stepper value={bulkQty[p.id] ?? bulkStep(p.unit)} step={bulkStep(p.unit)} min={bulkStep(p.unit)} max={bulkMax(p.unit)} onChange={(v) => setBulkQty((m) => ({ ...m, [p.id]: v }))} />
                    <Button title={t('add')} disabled={disabled} onPress={() => addProduct(p, bulkQty[p.id] ?? bulkStep(p.unit), [])} />
                  </View>
                ) : (
                  <Button title={disabled ? t('closed') : t('add')} disabled={disabled} onPress={() => (p.options?.length ? openSheet(p) : addProduct(p, 1, []))} />
                )}
              </Row>
            </Card>
          );
        }}
      />

      <Modal visible={!!sheetProduct} animationType="slide" transparent onRequestClose={() => setSheetProduct(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' }}>
          <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 16, maxHeight: '80%' }}>
            <Text style={{ fontSize: 18, fontWeight: '800', marginBottom: 4 }}>{sheetProduct?.name}</Text>
            <Text style={{ color: colors.gold, fontWeight: '800', marginBottom: 12 }}>{money(sheetTotal)}</Text>
            <ScrollView>
              {(sheetProduct?.options ?? []).map((g) => (
                <View key={g.id} style={{ marginBottom: 16 }}>
                  <Row>
                    <Text style={{ fontWeight: '700' }}>{g.name}</Text>
                    <Muted>{g.min_choices >= 1 ? t('required') : t('optional')}{g.max_choices > 1 ? ` · ${t('chooseUpTo')} ${g.max_choices}` : ''}</Muted>
                  </Row>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', marginTop: 8 }}>
                    {g.choices.map((c) => (
                      <Chip key={c.id} label={c.price_delta_cents ? `${c.label} (+${money(c.price_delta_cents)})` : c.label}
                        selected={(selected[g.id] ?? []).includes(c.id)} onPress={() => toggleChoice(g, c.id)} />
                    ))}
                  </View>
                </View>
              ))}
            </ScrollView>
            <Button title={t('addToCart')} disabled={!sheetValid} onPress={() => { if (sheetProduct) { addProduct(sheetProduct, 1, sheetOptions); setSheetProduct(null); } }} />
            <View style={{ height: 8 }} />
            <Button title={t('close')} kind="ghost" onPress={() => setSheetProduct(null)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}
