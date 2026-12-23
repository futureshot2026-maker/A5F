import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { SectionList, Text, View } from 'react-native';
import { MenuItem, Restaurant, money } from '../../../lib/api';
import { useCart } from '../../../lib/cart';
import { useApi } from '../../../lib/hooks';
import { errText, useLang } from '../../../lib/i18n';
import { Button, Card, GlyphBadge, Muted, Row, colors, cuisineGlyph } from '../../../lib/ui';

export default function RestaurantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useApi<{ restaurant: Restaurant; menu: MenuItem[] }>(`/restaurants/${id}`);
  const cart = useCart();
  const { t } = useLang();
  const navigation = useNavigation();
  useEffect(() => { navigation.setOptions({ title: data?.restaurant.name ?? '' }); }, [navigation, data?.restaurant.name]);
  if (error) return <Text style={{ padding: 16, color: colors.danger }}>{errText(t, error)}</Text>;
  if (!data) return null;
  const sections = Object.entries(data.menu.reduce<Record<string, MenuItem[]>>((acc, m) => ((acc[m.category] ??= []).push(m), acc), {})).map(([title, d]) => ({ title, data: d }));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      <Row style={{ justifyContent: 'flex-start', gap: 12, marginBottom: 4 }}>
        <GlyphBadge glyph={cuisineGlyph(data.restaurant.cuisine)} size={56} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 22, fontWeight: '800' }}>{data.restaurant.name}</Text>
          <Muted>{data.restaurant.cuisine}</Muted>
        </View>
      </Row>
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
