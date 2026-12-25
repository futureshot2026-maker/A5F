import { Link, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { Store, money } from '../../../lib/api';
import { useApi, useCategories, useLocation } from '../../../lib/hooks';
import { errText, etaReasonText, useLang } from '../../../lib/i18n';
import { Badge, Button, Card, Muted, Row, colors } from '../../../lib/ui';

export default function CategoryStores() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { loc } = useLocation();
  const { t, lang } = useLang();
  const categories = useCategories();
  const category = categories?.find((c) => c.slug === slug);
  const navigation = useNavigation();
  const title = category ? (lang === 'ar' ? category.name_ar : category.name_en) : '';
  useEffect(() => { navigation.setOptions({ title }); }, [navigation, title]);

  const path = loc ? `/stores?category=${encodeURIComponent(String(slug))}&lat=${loc.lat}&lng=${loc.lng}` : null;
  const { data, error, loading, reload } = useApi<{ stores: Store[] }>(path);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      {loading && <ActivityIndicator />}
      {error && <View><Text style={{ color: colors.danger }}>{errText(t, error)}</Text><Button title={t('retry')} kind="ghost" onPress={reload} /></View>}
      <FlatList
        data={data?.stores ?? []}
        keyExtractor={(st) => String(st.id)}
        ListEmptyComponent={!loading ? <Muted>{t('noResults')}</Muted> : undefined}
        renderItem={({ item: st }) => {
          const blocked = !st.is_open || st.deliverable === false;
          return (
            <Link href={{ pathname: st.category === 'mall' ? '/(customer)/mall/[id]' : '/(customer)/store/[id]', params: { id: st.id, etaMinutes: st.eta_minutes, etaReason: st.eta_reason ?? undefined } }} asChild>
              <Pressable accessibilityRole="button" style={{ opacity: blocked ? 0.55 : 1 }}>
                <Card>
                  <Row>
                    <Text style={{ fontSize: 17, fontWeight: '800' }}>{st.name}</Text>
                    <Text style={{ color: colors.gold, fontWeight: '700' }}>{st.eta_minutes ? `${st.eta_minutes} ${t('unitMin')}` : ''}</Text>
                  </Row>
                  <Muted>{st.distance_km != null ? `${st.distance_km} ${t('unitKm')}` : ''} · {t('min')} {money(st.min_order_cents)}</Muted>
                  {st.eta_reason ? <Text style={{ color: colors.gold, fontSize: 12, marginTop: 2 }}>{etaReasonText(t, st.eta_reason)}</Text> : null}
                  {st.verified === 1 || st.price_match_pledge === 1 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      {st.verified === 1 ? <Badge text={t('verifiedBadge')} tone="ok" /> : null}
                      {st.price_match_pledge === 1 ? <Badge text={t('priceMatchPledgeBadge')} tone="gold" /> : null}
                    </View>
                  ) : null}
                  {!st.is_open ? <Text style={{ color: colors.danger, marginTop: 4 }}>{t('closed')}</Text> : st.deliverable === false ? <Text style={{ color: colors.danger, marginTop: 4 }}>{t('outOfRange')}</Text> : null}
                </Card>
              </Pressable>
            </Link>
          );
        }}
      />
    </View>
  );
}
