import { Link } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, Text, View } from 'react-native';
import { SearchResult, Store, money } from '../../lib/api';
import { useApi, useCategories, useLocation } from '../../lib/hooks';
import { errText, etaReasonText, useLang } from '../../lib/i18n';
import { normalizeArabic, stripDiacritics } from '../../lib/search';
import { Badge, Card, Field, GlyphBadge, Muted, Row, colors } from '../../lib/ui';

// Debounce before hitting the server while the user is still typing.
function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(id);
  }, [value, delayMs]);
  return debounced;
}

function StoreCard({ store }: { store: Store }) {
  const { t } = useLang();
  const blocked = !store.is_open || store.deliverable === false;
  return (
    <Link href={{ pathname: store.category === 'mall' ? '/(customer)/mall/[id]' : '/(customer)/store/[id]', params: { id: store.id, etaMinutes: store.eta_minutes, etaReason: store.eta_reason ?? undefined } }} asChild>
      <Pressable accessibilityRole="button" style={{ opacity: blocked ? 0.55 : 1 }}>
        <Card>
          <Row>
            <Text style={{ fontSize: 17, fontWeight: '800' }}>{store.name}</Text>
            <Text style={{ color: colors.gold, fontWeight: '700' }}>{store.eta_minutes ? `${store.eta_minutes} ${t('unitMin')}` : ''}</Text>
          </Row>
          <Muted>{store.distance_km != null ? `${store.distance_km} ${t('unitKm')}` : ''} · {t('min')} {money(store.min_order_cents)}</Muted>
          {store.eta_reason ? <Text style={{ color: colors.gold, fontSize: 12, marginTop: 2 }}>{etaReasonText(t, store.eta_reason)}</Text> : null}
          {store.verified === 1 || store.price_match_pledge === 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
              {store.verified === 1 ? <Badge text={t('verifiedBadge')} tone="ok" /> : null}
              {store.price_match_pledge === 1 ? <Badge text={t('priceMatchPledgeBadge')} tone="gold" /> : null}
            </View>
          ) : null}
          {!store.is_open ? <Text style={{ color: colors.danger, marginTop: 4 }}>{t('closed')}</Text> : store.deliverable === false ? <Text style={{ color: colors.danger, marginTop: 4 }}>{t('outOfRange')}</Text> : null}
        </Card>
      </Pressable>
    </Link>
  );
}

export default function Home() {
  const { loc } = useLocation();
  const { t, lang } = useLang();
  const categories = useCategories();
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);

  // Fetched unconditionally (not just when idle) so its already-loaded, full
  // Store objects can also back the Arabic-dialect-tolerant match below.
  const nearbyPath = loc ? `/stores?lat=${loc.lat}&lng=${loc.lng}` : null;
  const { data: nearby, loading: nearbyLoading } = useApi<{ stores: Store[] }>(nearbyPath);

  // Diacritics-only stripping is always safe to send to the server's raw substring
  // search (server/src/app.js GET /search has no normalization of its own) — it
  // can only widen matches, never narrow them away from a correctly-spelled name.
  const searchPath = loc && query.length >= 2 ? `/search?q=${encodeURIComponent(stripDiacritics(query))}&lat=${loc.lat}&lng=${loc.lng}` : null;
  const { data: results, error: searchError, loading: searchLoading } = useApi<SearchResult>(searchPath);

  // Folding hamza/alef-maqsura/taa-marbuta variants (normalizeArabic) is lossy and
  // only safe to use when comparing two strings both already folded the same way —
  // so it runs here, locally, against the nearby stores already loaded on this
  // device, to catch dialect-spelled queries ("صيدليه") against a correctly-spelled
  // stored name ("صيدلية") that the server's raw substring search would miss.
  // This only covers nearby stores (no full store/product catalog is available to
  // the client) — it supplements, never replaces, the server's own results.
  const normQuery = normalizeArabic(query);
  const dialectMatchedStores = query.length >= 2
    ? (nearby?.stores ?? []).filter((s) => normalizeArabic(s.name).includes(normQuery) && !(results?.stores ?? []).some((rs) => rs.id === s.id))
    : [];
  const matchedStores = [...(results?.stores ?? []), ...dialectMatchedStores];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ padding: 16, paddingBottom: 0 }}>
        <Field label={t('searchPlaceholder')} value={q} onChangeText={setQ} />
      </View>
      {query.length >= 2 ? (
        <View style={{ flex: 1, paddingHorizontal: 16 }}>
          {searchLoading && <ActivityIndicator />}
          {searchError && <Text style={{ color: colors.danger }}>{errText(t, searchError)}</Text>}
          <FlatList
            data={[...matchedStores.map((s) => ({ kind: 'store' as const, s })), ...(results?.products ?? []).map((p) => ({ kind: 'product' as const, p }))]}
            keyExtractor={(r, i) => (r.kind === 'store' ? `s${r.s.id}` : `p${r.p.id}`) + i}
            ListEmptyComponent={!searchLoading ? <Muted>{t('noResults')}</Muted> : undefined}
            renderItem={({ item }) =>
              item.kind === 'store' ? (
                <StoreCard store={item.s} />
              ) : (
                <Link href={{ pathname: '/(customer)/store/[id]', params: { id: item.p.store_id } }} asChild>
                  <Pressable accessibilityRole="button">
                    <Card>
                      <Row style={{ justifyContent: 'flex-start', gap: 10 }}>
                        <GlyphBadge glyph={item.p.image_emoji ?? '🛍️'} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ fontWeight: '700' }}>{item.p.name}</Text>
                          <Muted>{item.p.store_name} · {money(item.p.price_cents)}</Muted>
                        </View>
                      </Row>
                    </Card>
                  </Pressable>
                </Link>
              )
            }
          />
        </View>
      ) : (
        <FlatList
          contentContainerStyle={{ padding: 16 }}
          data={[{ _section: 'categories' as const }, { _section: 'nearby' as const }]}
          keyExtractor={(x) => x._section}
          renderItem={({ item }) =>
            item._section === 'categories' ? (
              <View style={{ marginBottom: 20 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', marginBottom: 10 }}>{t('categories')}</Text>
                {!categories ? (
                  <ActivityIndicator />
                ) : (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    {categories.map((c) => (
                      <Link key={c.slug} href={{ pathname: '/(customer)/category/[slug]', params: { slug: c.slug } }} asChild>
                        <Pressable accessibilityRole="button" style={{ width: '31%' }}>
                          <Card style={{ alignItems: 'center', paddingVertical: 16 }}>
                            <Text style={{ fontSize: 28, marginBottom: 6 }}>{c.icon}</Text>
                            <Text style={{ fontWeight: '700', textAlign: 'center' }}>{lang === 'ar' ? c.name_ar : c.name_en}</Text>
                          </Card>
                        </Pressable>
                      </Link>
                    ))}
                  </View>
                )}
              </View>
            ) : (
              <View>
                <Text style={{ fontSize: 18, fontWeight: '800', marginBottom: 10 }}>{t('nearby')}</Text>
                {nearbyLoading && <ActivityIndicator />}
                {(nearby?.stores ?? []).map((st) => <StoreCard key={st.id} store={st} />)}
              </View>
            )
          }
        />
      )}
    </View>
  );
}
