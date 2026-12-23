import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { ApiError, Order, api, money } from '../../lib/api';
import { FALLBACK, useApi } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, ErrorText, Muted, Row, colors } from '../../lib/ui';

type Avail = { id: number; status: string; restaurant: { name: string; address: string }; dest_line: string; delivery_fee_cents: number; to_restaurant_km: number | null };

export default function CourierHome() {
  const { t } = useLang();
  const [online, setOnline] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sub = useRef<Location.LocationSubscription | null>(null);
  const avail = useApi<{ orders: Avail[] }>(online ? '/courier/available' : null, 6000);
  const mine = useApi<{ orders: Order[] }>('/orders', 6000);

  const fail = (e: unknown) => setErr(errText(t, e instanceof ApiError ? e.code : 'unknown'));

  const toggle = async (v: boolean) => {
    setErr(null);
    try {
      let pos = FALLBACK;
      if (v) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') { const p = await Location.getCurrentPositionAsync({}); pos = { lat: p.coords.latitude, lng: p.coords.longitude }; }
      }
      await api('POST', '/courier/state', { online: v, lat: pos.lat, lng: pos.lng });
      setOnline(v);
    } catch (e) { fail(e); }
  };

  // While online, stream position to the server (foreground only).
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) return;
      sub.current = await Location.watchPositionAsync({ timeInterval: 10000, distanceInterval: 20, accuracy: Location.Accuracy.Balanced }, (p) => {
        api('POST', '/courier/location', { lat: p.coords.latitude, lng: p.coords.longitude }).catch(() => {});
      });
    })();
    return () => { cancelled = true; sub.current?.remove(); sub.current = null; };
  }, [online]);

  const claim = async (id: number) => { setErr(null); try { await api('POST', `/courier/orders/${id}/claim`); await Promise.all([avail.reload(), mine.reload()]); } catch (e) { fail(e); await avail.reload(); } };
  const setStatus = async (id: number, status: string) => { setErr(null); try { await api('POST', `/orders/${id}/status`, { status }); await mine.reload(); } catch (e) { fail(e); } };
  const active = (mine.data?.orders ?? []).filter((o) => !['delivered', 'cancelled', 'rejected'].includes(o.status));

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Card><Row><Text style={{ fontWeight: '800' }}>{online ? t('online') : t('offline')}</Text><Switch value={online} onValueChange={toggle} accessibilityLabel={t('online')} /></Row></Card>
      <ErrorText text={err} />
      <Text style={{ fontWeight: '800', fontSize: 18, marginVertical: 8 }}>{t('active')}</Text>
      {active.map((o) => (
        <Card key={o.id}>
          <Text style={{ fontWeight: '800' }}>#{o.id} · {o.restaurant.name}</Text>
          <Muted>{o.restaurant.address} → {o.dest_line}</Muted>
          <Muted>{t('s_' + o.status)} · {o.payment_method === 'cash' ? `${t('cash')}: ${money(o.total_cents)}` : t('card')}</Muted>
          <View style={{ height: 8 }} />
          {o.status === 'ready' && <Button title={t('markPicked')} onPress={() => setStatus(o.id, 'picked_up')} />}
          {o.status === 'picked_up' && <Button title={t('markDelivered')} onPress={() => setStatus(o.id, 'delivered')} />}
          {['accepted', 'preparing'].includes(o.status) && <Muted>{t('s_' + o.status)}…</Muted>}
        </Card>
      ))}
      {online && <>
        <Text style={{ fontWeight: '800', fontSize: 18, marginVertical: 8 }}>{t('available')}</Text>
        {(avail.data?.orders ?? []).map((o) => (
          <Card key={o.id}>
            <Row><Text style={{ fontWeight: '800' }}>{o.restaurant.name}</Text><Text>{money(o.delivery_fee_cents)}</Text></Row>
            <Muted>{o.restaurant.address} → {o.dest_line}{o.to_restaurant_km != null ? ` · ${o.to_restaurant_km} km` : ''}</Muted>
            <View style={{ height: 8 }} /><Button title={t('claim')} onPress={() => claim(o.id)} />
          </Card>
        ))}
      </>}
    </ScrollView>
  );
}
