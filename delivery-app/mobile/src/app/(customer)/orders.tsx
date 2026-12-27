import { Link, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { ApiError, Order, OrderItemOption, Product, StoreDetail, api, money } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { useApi, useCategories } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, Muted, Row, colors } from '../../lib/ui';

export default function Orders() {
  const { t, isRTL } = useLang();
  const router = useRouter();
  const cart = useCart();
  const categories = useCategories();
  const { data } = useApi<{ orders: Order[] }>('/orders', 8000);
  const orders = data?.orders ?? [];
  const [reorderingId, setReorderingId] = useState<number | null>(null);

  // Re-adds a delivered order's items to the cart, checked against the store's
  // *current* product list — an item that was available when ordered may be out
  // of stock or discontinued now, so we only re-add what is honestly still there
  // and tell the user by name which ones were skipped (never silently drop them).
  const doReorder = async (order: Order) => {
    setReorderingId(order.id);
    try {
      const detail = await api<StoreDetail>('GET', `/stores/${order.store.id}`);
      const categoryMeta = detail.store.category_info ?? categories?.find((c) => c.slug === detail.store.category) ?? null;
      const byId = new Map(detail.products.map((p) => [p.id, p]));
      const unavailableNames: string[] = [];
      const toAdd: { product: Product; quantity: number; options: OrderItemOption[] }[] = [];
      for (const item of order.items) {
        const p = byId.get(item.product_id);
        if (!p || !p.available || (p.stock_qty !== null && p.stock_qty <= 0)) unavailableNames.push(item.name);
        else toAdd.push({ product: p, quantity: item.quantity, options: item.options_snapshot ?? [] });
      }
      if (!toAdd.length) {
        Alert.alert(t('reorderNoneAvailableTitle'), t('reorderNoneAvailableBody'));
        return;
      }
      cart.clear();
      toAdd.forEach(({ product, quantity, options }) => cart.addToCurrentStore(product, detail.store.id, detail.store.name, categoryMeta, options, quantity));
      if (unavailableNames.length) {
        Alert.alert(t('reorderSomeUnavailableTitle'), `${t('reorderSomeUnavailableBody')}\n${unavailableNames.join(isRTL ? '، ' : ', ')}`, [
          { text: t('viewCart'), onPress: () => router.push('/(customer)/cart') },
        ]);
      } else {
        router.push('/(customer)/cart');
      }
    } catch (e) {
      Alert.alert(t('reorderErrorTitle'), errText(t, e instanceof ApiError ? e.code : 'unknown'));
    } finally {
      setReorderingId(null);
    }
  };

  const reorder = (order: Order) => {
    if (cart.lines.length) {
      Alert.alert(t('switchStoreTitle'), t('reorderReplaceCartBody'), [
        { text: t('switchStoreCancel'), style: 'cancel' },
        { text: t('switchStoreConfirm'), style: 'destructive', onPress: () => doReorder(order) },
      ]);
    } else doReorder(order);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      {!orders.length && <Text>{t('noOrders')}</Text>}
      <FlatList data={orders} keyExtractor={(o) => String(o.id)} renderItem={({ item: o }) => (
        <Card>
          <Link href={{ pathname: '/(customer)/order/[id]', params: { id: o.id } }} asChild>
            <Pressable accessibilityRole="button">
              <Row><Text style={{ fontWeight: '800' }}>{o.store.name}</Text><Text>{money(o.total_cents)}</Text></Row>
              <Muted>#{o.id} · {t('s_' + o.status)}</Muted>
            </Pressable>
          </Link>
          {o.status === 'delivered' && (
            <>
              <View style={{ height: 8 }} />
              <Button kind="ghost" title={t('reorder')} busy={reorderingId === o.id} onPress={() => reorder(o)} />
            </>
          )}
        </Card>
      )} />
    </View>
  );
}
