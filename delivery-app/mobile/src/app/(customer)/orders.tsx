import { Link } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';
import { Order, money } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { useLang } from '../../lib/i18n';
import { Card, Muted, Row, colors } from '../../lib/ui';

export default function Orders() {
  const { t } = useLang();
  const { data } = useApi<{ orders: Order[] }>('/orders', 8000);
  const orders = data?.orders ?? [];
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      {!orders.length && <Text>{t('noOrders')}</Text>}
      <FlatList data={orders} keyExtractor={(o) => String(o.id)} renderItem={({ item: o }) => (
        <Link href={{ pathname: '/(customer)/order/[id]', params: { id: o.id } }} asChild>
          <Pressable accessibilityRole="button"><Card>
            <Row><Text style={{ fontWeight: '800' }}>{o.restaurant.name}</Text><Text>{money(o.total_cents)}</Text></Row>
            <Muted>#{o.id} · {t('s_' + o.status)}</Muted>
          </Card></Pressable>
        </Link>
      )} />
    </View>
  );
}
