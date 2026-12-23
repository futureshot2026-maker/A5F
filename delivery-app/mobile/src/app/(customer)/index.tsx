import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { Restaurant, money } from '../../lib/api';
import { useApi, useLocation } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, Field, GlyphBadge, Muted, Row, colors, cuisineGlyph } from '../../lib/ui';

export default function Restaurants() {
  const { loc } = useLocation();
  const { t } = useLang();
  const [q, setQ] = useState('');
  const path = loc ? `/restaurants?lat=${loc.lat}&lng=${loc.lng}${q ? `&search=${encodeURIComponent(q)}` : ''}` : null;
  const { data, error, loading, reload } = useApi<{ restaurants: Restaurant[] }>(path);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      <Field label={t('search')} value={q} onChangeText={setQ} />
      {loading && <ActivityIndicator />}
      {error && <View><Text style={{ color: colors.danger }}>{errText(t, error)}</Text><Button title={t('retry')} kind="ghost" onPress={reload} /></View>}
      <FlatList
        data={data?.restaurants ?? []}
        keyExtractor={(r) => String(r.id)}
        renderItem={({ item: r }) => {
          const blocked = !r.is_open || r.deliverable === false;
          return (
            <Link href={{ pathname: '/(customer)/restaurant/[id]', params: { id: r.id } }} asChild>
              <Pressable accessibilityRole="button" style={{ opacity: blocked ? 0.55 : 1 }}>
                <Card>
                  <Row>
                    <Row style={{ justifyContent: 'flex-start', gap: 10 }}>
                      <GlyphBadge glyph={cuisineGlyph(r.cuisine)} />
                      <Text style={{ fontSize: 18, fontWeight: '800' }}>{r.name}</Text>
                    </Row>
                    <Text style={{ color: colors.gold, fontWeight: '700' }}>{r.eta_minutes ? `${r.eta_minutes} min` : ''}</Text>
                  </Row>
                  <Muted>{r.cuisine} · {r.distance_km != null ? `${r.distance_km} km` : ''} · {t('min')} {money(r.min_order_cents)}</Muted>
                  {!r.is_open ? <Text style={{ color: colors.danger, marginTop: 4 }}>{t('closed')}</Text> : r.deliverable === false ? <Text style={{ color: colors.danger, marginTop: 4 }}>{t('outOfRange')}</Text> : null}
                </Card>
              </Pressable>
            </Link>
          );
        }}
      />
    </View>
  );
}
