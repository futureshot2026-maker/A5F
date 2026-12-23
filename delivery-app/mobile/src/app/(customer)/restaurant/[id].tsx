import { useLocalSearchParams } from 'expo-router';
import { SectionList, Text, View } from 'react-native';
import { MenuItem, Restaurant, money } from '../../../lib/api';
import { useCart } from '../../../lib/cart';
import { useApi } from '../../../lib/hooks';
import { errText, t } from '../../../lib/i18n';
import { Button, Card, Muted, Row, colors } from '../../../lib/ui';

export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useApi<{ restaurant: Restaurant; menu: MenuItem[] }>(`/restaurants/${id}`);
  const cart = useCart();
  if (error) return <Text style={{ padding: 16, color: colors.danger }}>{errText(error)}</Text>;
  if (!data) return null;
  const sections = Object.entries(data.menu.reduce<Record<string, MenuItem[]>>((acc, m) => ((acc[m.category] ??= []).push(m), acc), {})).map(([title, d]) => ({ title, data: d }));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      <Text style={{ fontSize: 26, fontWeight: '800' }}>{data.restaurant.name}</Text>
      <Muted>{data.restaurant.description} · {data.restaurant.address}</Muted>
      <SectionList
        sections={sections}
        keyExtractor={(m) => String(m.id)}
        renderSectionHeader={({ section }) => <Text style={{ fontWeight: '800', marginTop: 16, marginBottom: 8 }}>{section.title}</Text>}
        renderItem={({ item: m }) => (
          <Card>
            <Row>
              <View style={{ flex: 1 }}><Text style={{ fontWeight: '700' }}>{m.name}</Text><Muted>{m.description}</Muted><Text style={{ marginTop: 4 }}>{money(m.price_cents)}</Text></View>
              <Button title={m.available ? t('add') : t('closed')} disabled={!m.available || !data.restaurant.is_open} onPress={() => cart.add(m, data.restaurant.name)} />
            </Row>
          </Card>
        )}
      />
    </View>
  );
}
