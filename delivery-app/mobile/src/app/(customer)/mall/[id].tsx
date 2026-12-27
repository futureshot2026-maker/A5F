import { Link, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { FlatList, Pressable, Text, View } from 'react-native';
import { StoreDetail } from '../../../lib/api';
import { useApi } from '../../../lib/hooks';
import { errText, useLang } from '../../../lib/i18n';
import { Badge, Card, Muted, Row, colors } from '../../../lib/ui';

export default function MallScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error } = useApi<StoreDetail>(`/stores/${id}`);
  const { t } = useLang();
  const navigation = useNavigation();
  useEffect(() => { navigation.setOptions({ title: data?.store.name ?? t('mall') }); }, [navigation, data?.store.name, t]);
  if (error) return <Text style={{ padding: 16, color: colors.danger }}>{errText(t, error)}</Text>;
  if (!data) return null;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
      <Text style={{ fontSize: 22, fontWeight: '800' }}>{data.store.name}</Text>
      <Muted>{data.store.address}</Muted>
      <Text style={{ fontSize: 16, fontWeight: '800', marginTop: 16, marginBottom: 8 }}>{t('storesInMall')}</Text>
      <FlatList
        data={data.children ?? []}
        keyExtractor={(st) => String(st.id)}
        ListEmptyComponent={<Muted>{t('noResults')}</Muted>}
        renderItem={({ item: st }) => {
          const blocked = !st.is_open;
          return (
            <Link href={{ pathname: '/(customer)/store/[id]', params: { id: st.id } }} asChild>
              <Pressable accessibilityRole="button" style={{ opacity: blocked ? 0.55 : 1 }}>
                <Card>
                  <Row><Text style={{ fontSize: 16, fontWeight: '800' }}>{st.name}</Text></Row>
                  {st.verified === 1 || st.price_match_pledge === 1 ? (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                      {st.verified === 1 ? <Badge text={t('verifiedBadge')} tone="ok" /> : null}
                      {st.price_match_pledge === 1 ? <Badge text={t('priceMatchPledgeBadge')} tone="gold" /> : null}
                    </View>
                  ) : null}
                  {!st.is_open ? <Text style={{ color: colors.danger, marginTop: 4 }}>{t('closed')}</Text> : null}
                </Card>
              </Pressable>
            </Link>
          );
        }}
      />
    </View>
  );
}
