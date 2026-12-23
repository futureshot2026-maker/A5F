import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { ApiError, Category, Order, api, getCategories, money } from '../../lib/api';
import { FALLBACK, useApi } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, ErrorText, Muted, Row, colors } from '../../lib/ui';

// Matches GET /courier/available in server/src/app.js: store is a plain {name,address,lat,lng}
// (no category — delivery-code collection only matters once the order reaches 'picked_up', via /orders).
type Avail = { id: number; status: string; store: { name: string; address: string }; dest_line: string; delivery_fee_cents: number; to_store_km: number | null };
const FAIL_REASONS = ['customer_unreachable', 'wrong_address', 'refused', 'other'] as const;
const REASON_KEY: Record<(typeof FAIL_REASONS)[number], string> = {
  customer_unreachable: 'reasonCustomerUnreachable', wrong_address: 'reasonWrongAddress', refused: 'reasonRefused', other: 'reasonOther',
};

export default function CourierHome() {
  const { t } = useLang();
  const [online, setOnline] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const sub = useRef<Location.LocationSubscription | null>(null);
  const avail = useApi<{ orders: Avail[] }>(online ? '/courier/available' : null, 6000);
  const mine = useApi<{ orders: Order[] }>('/orders', 6000);
  // Per-order UI state: the delivery-code entry box, and the "could not deliver" reason picker.
  const [codeInput, setCodeInput] = useState<Record<number, string>>({});
  const [reasonOpen, setReasonOpen] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);
  // The order itself has no requires_delivery_code flag (see Order.store comment in api.ts);
  // look it up from the category slug once categories are loaded.
  const [categories, setCategories] = useState<Category[] | null>(null);
  useEffect(() => { getCategories().then(setCategories).catch(() => {}); }, []);
  const requiresCode = (slug: string) => categories?.find((c) => c.slug === slug)?.requires_delivery_code === 1;

  const fail = (e: unknown) => {
    // server/src/app.js: wrong delivery_code responses carry {attempts_remaining, locked} in the body;
    // once locked, the error code changes to 'locked_pending_admin' (errText falls back to that key).
    if (e instanceof ApiError && e.code === 'bad_delivery_code') {
      const body = e.body as { attempts_remaining?: number } | undefined;
      return setErr(body?.attempts_remaining != null ? `${errText(t, 'bad_delivery_code')} (${body.attempts_remaining})` : errText(t, 'bad_delivery_code'));
    }
    setErr(errText(t, e instanceof ApiError ? e.code : 'unknown'));
  };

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
  const setStatus = async (id: number, body: { status: string; delivery_code?: string; reason?: string }) => {
    setErr(null); setBusyId(id);
    try {
      await api('POST', `/orders/${id}/status`, body);
      setCodeInput((p) => ({ ...p, [id]: '' })); setReasonOpen(null);
      await mine.reload();
    } catch (e) { fail(e); }
    setBusyId(null);
  };
  const active = (mine.data?.orders ?? []).filter((o) => !['delivered', 'cancelled', 'rejected', 'delivery_failed'].includes(o.status));

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Card><Row><Text style={{ fontWeight: '800' }}>{online ? t('online') : t('offline')}</Text><Switch value={online} onValueChange={toggle} accessibilityLabel={t('online')} /></Row></Card>
      <ErrorText text={err} />
      <Text style={{ fontWeight: '800', fontSize: 18, marginVertical: 8 }}>{t('active')}</Text>
      {active.map((o) => (
        <Card key={o.id}>
          <Text style={{ fontWeight: '800' }}>#{o.id} · {o.store.name}</Text>
          <Muted>{o.store.address} → {o.dest_line}</Muted>
          <Muted>{t('s_' + o.status)} · {o.payment_method === 'cash' ? `${t('cash')}: ${money(o.total_cents)}` : t('card')}</Muted>
          <View style={{ height: 8 }} />
          {o.status === 'ready' && <Button title={t('markPicked')} busy={busyId === o.id} onPress={() => setStatus(o.id, { status: 'picked_up' })} />}
          {o.status === 'picked_up' && (
            <>
              {requiresCode(o.store.category) ? (
                <>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 6 }}>{t('deliveryCode')}</Text>
                  <Muted>{t('enterDeliveryCode')}</Muted>
                  <TextInput value={codeInput[o.id] ?? ''} onChangeText={(v) => setCodeInput((p) => ({ ...p, [o.id]: v }))}
                    keyboardType="number-pad" maxLength={4} accessibilityLabel={t('deliveryCode')}
                    style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 10, marginVertical: 8, fontSize: 18, letterSpacing: 4, textAlign: 'center' }} />
                  <Button title={t('confirmDelivery')} busy={busyId === o.id} disabled={(codeInput[o.id] ?? '').length !== 4}
                    onPress={() => setStatus(o.id, { status: 'delivered', delivery_code: codeInput[o.id] })} />
                </>
              ) : (
                <Button title={t('markDelivered')} busy={busyId === o.id} onPress={() => setStatus(o.id, { status: 'delivered' })} />
              )}
              <View style={{ height: 8 }} />
              {reasonOpen === o.id ? (
                <Card style={{ backgroundColor: colors.bg }}>
                  <Text style={{ fontWeight: '700', marginBottom: 6 }}>{t('deliveryFailedReasonTitle')}</Text>
                  {FAIL_REASONS.map((r) => (
                    <View key={r} style={{ marginBottom: 6 }}>
                      <Button kind="ghost" title={t(REASON_KEY[r])} busy={busyId === o.id} onPress={() => setStatus(o.id, { status: 'delivery_failed', reason: r })} />
                    </View>
                  ))}
                  <Button kind="ghost" title={t('close')} onPress={() => setReasonOpen(null)} />
                </Card>
              ) : (
                <Button kind="danger" title={t('couldNotDeliver')} onPress={() => setReasonOpen(o.id)} />
              )}
            </>
          )}
          {['accepted', 'preparing'].includes(o.status) && <Muted>{t('s_' + o.status)}…</Muted>}
        </Card>
      ))}
      {online && <>
        <Text style={{ fontWeight: '800', fontSize: 18, marginVertical: 8 }}>{t('available')}</Text>
        {(avail.data?.orders ?? []).map((o) => (
          <Card key={o.id}>
            <Row><Text style={{ fontWeight: '800' }}>{o.store.name}</Text><Text>{money(o.delivery_fee_cents)}</Text></Row>
            <Muted>{o.store.address} → {o.dest_line}{o.to_store_km != null ? ` · ${o.to_store_km} ${t('unitKm')}` : ''}</Muted>
            <View style={{ height: 8 }} /><Button title={t('claim')} onPress={() => claim(o.id)} />
          </Card>
        ))}
      </>}
    </ScrollView>
  );
}
