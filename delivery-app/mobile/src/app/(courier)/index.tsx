import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { ApiError, Category, Order, api, getCategories, money } from '../../lib/api';
import { FALLBACK, useApi, usePendingOrderIds, usePendingSyncCount } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { apiOrQueue, onQueuedRequestSynced } from '../../lib/offlineQueue';
import { nearestCityId } from '../../lib/palestine';
import { Badge, Button, Card, ErrorText, Muted, Row, colors } from '../../lib/ui';

// Matches GET /courier/available in server/src/app.js: store is a plain {name,address,lat,lng}
// (no category — delivery-code collection only matters once the order reaches 'picked_up', via /orders).
type Avail = { id: number; status: string; store: { name: string; address: string }; dest_line: string; delivery_fee_cents: number; to_store_km: number | null };
const FAIL_REASONS = ['customer_unreachable', 'wrong_address', 'refused', 'other'] as const;
const REASON_KEY: Record<(typeof FAIL_REASONS)[number], string> = {
  customer_unreachable: 'reasonCustomerUnreachable', wrong_address: 'reasonWrongAddress', refused: 'reasonRefused', other: 'reasonOther',
};

// Wave 3 (JWA-72/JWA-74): one-tap road/checkpoint report. Kept deliberately
// simple (tap a kind, done) rather than exposing every WAVE3_BRIEF.md field —
// defaults below are fixed and already inside its caps (radius_m<=3000,
// extra_minutes<=90, ttl_minutes<=240).
const REPORT_KINDS = ['closure', 'checkpoint_delay', 'power_outage'] as const;
type ReportKind = (typeof REPORT_KINDS)[number];
const REPORT_KIND_KEY: Record<ReportKind, string> = { closure: 'reportKindClosure', checkpoint_delay: 'reportKindCheckpointDelay', power_outage: 'reportKindPowerOutage' };
const REPORT_DEFAULTS: Record<ReportKind, { extra_minutes: number; radius_m: number; ttl_minutes: number }> = {
  closure: { extra_minutes: 20, radius_m: 500, ttl_minutes: 120 },
  checkpoint_delay: { extra_minutes: 15, radius_m: 800, ttl_minutes: 90 },
  power_outage: { extra_minutes: 10, radius_m: 1000, ttl_minutes: 180 },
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

  // Offline queue (JWA-74): actions that failed only because of no network
  // wait here and retry automatically; see lib/offlineQueue.ts.
  const pendingCount = usePendingSyncCount();
  const pendingOrderIds = usePendingOrderIds();
  useEffect(() => onQueuedRequestSynced((req) => { if (/^\/orders\/\d+\/status$/.test(req.path)) mine.reload(); }), [mine.reload]);

  // Road/checkpoint report sheet (JWA-72/JWA-74) state.
  const lastLoc = useRef<{ lat: number; lng: number } | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportBusy, setReportBusy] = useState<ReportKind | null>(null);
  const [reportDone, setReportDone] = useState<'sent' | 'queued' | null>(null);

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
        if (status === 'granted') { const p = await Location.getCurrentPositionAsync({}); pos = { lat: p.coords.latitude, lng: p.coords.longitude }; lastLoc.current = pos; }
      }
      await api('POST', '/courier/state', { online: v, lat: pos.lat, lng: pos.lng });
      setOnline(v);
    } catch (e) { fail(e); }
  };

  // While online, stream position to the server (foreground only). Pings go
  // through the offline queue so a stretch with no signal doesn't just drop
  // updates — they retry once the network returns (see lib/offlineQueue.ts).
  useEffect(() => {
    if (!online) return;
    let cancelled = false;
    (async () => {
      const { status } = await Location.getForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) return;
      sub.current = await Location.watchPositionAsync({ timeInterval: 10000, distanceInterval: 20, accuracy: Location.Accuracy.Balanced }, (p) => {
        const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        lastLoc.current = pos;
        apiOrQueue('POST', '/courier/location', pos).catch(() => {});
      });
    })();
    return () => { cancelled = true; sub.current?.remove(); sub.current = null; };
  }, [online]);

  const claim = async (id: number) => { setErr(null); try { await api('POST', `/courier/orders/${id}/claim`); await Promise.all([avail.reload(), mine.reload()]); } catch (e) { fail(e); await avail.reload(); } };
  // Status updates also go through the offline queue: if there is genuinely no
  // network right now, the update is queued (apiOrQueue returns null) and the
  // order shows a "pending sync" badge instead of the courier losing the tap.
  const setStatus = async (id: number, body: { status: string; delivery_code?: string; reason?: string }) => {
    setErr(null); setBusyId(id);
    try {
      const sent = await apiOrQueue('POST', `/orders/${id}/status`, body);
      setCodeInput((p) => ({ ...p, [id]: '' })); setReasonOpen(null);
      if (sent) await mine.reload();
    } catch (e) { fail(e); }
    setBusyId(null);
  };

  // One-tap road/checkpoint report: uses the last known position (from the
  // online toggle or the location stream above), falling back to a fresh GPS
  // fix if neither is available yet.
  const submitReport = async (kind: ReportKind) => {
    setErr(null); setReportBusy(kind); setReportDone(null);
    try {
      let pos = lastLoc.current;
      if (!pos) {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status === 'granted') { const p = await Location.getCurrentPositionAsync({}); pos = { lat: p.coords.latitude, lng: p.coords.longitude }; }
        else pos = FALLBACK;
      }
      const d = REPORT_DEFAULTS[kind];
      const sent = await apiOrQueue('POST', '/road-reports', { city_id: nearestCityId(pos.lat, pos.lng), lat: pos.lat, lng: pos.lng, kind, ...d });
      setReportDone(sent ? 'sent' : 'queued');
      setReportOpen(false);
    } catch (e) { fail(e); }
    setReportBusy(null);
  };
  const active = (mine.data?.orders ?? []).filter((o) => !['delivered', 'cancelled', 'rejected', 'delivery_failed'].includes(o.status));

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Card>
        <Row><Text style={{ fontWeight: '800' }}>{online ? t('online') : t('offline')}</Text><Switch value={online} onValueChange={toggle} accessibilityLabel={t('online')} /></Row>
        {pendingCount > 0 && <View style={{ marginTop: 8 }}><Badge text={t('pendingSyncCount').replace('{n}', String(pendingCount))} tone="mute" /></View>}
      </Card>
      <Card>
        <Row><Text style={{ fontWeight: '800' }}>{t('reportRoadIssue')}</Text><Button kind="ghost" title={reportOpen ? t('close') : t('reportRoadIssueButton')} onPress={() => { setReportOpen((v) => !v); setReportDone(null); }} /></Row>
        {reportOpen && (
          <View style={{ marginTop: 8 }}>
            <Muted>{t('reportRoadIssueHint')}</Muted>
            {REPORT_KINDS.map((k) => (
              <View key={k} style={{ marginTop: 8 }}>
                <Button kind="ghost" title={t(REPORT_KIND_KEY[k])} busy={reportBusy === k} onPress={() => submitReport(k)} />
              </View>
            ))}
          </View>
        )}
        {reportDone === 'sent' && <View style={{ marginTop: 8 }}><Muted>{t('reportRoadIssueSent')}</Muted></View>}
        {reportDone === 'queued' && <View style={{ marginTop: 8 }}><Badge text={t('pendingSync')} tone="mute" /></View>}
      </Card>
      <ErrorText text={err} />
      <Text style={{ fontWeight: '800', fontSize: 18, marginVertical: 8 }}>{t('active')}</Text>
      {active.map((o) => (
        <Card key={o.id}>
          <Row><Text style={{ fontWeight: '800' }}>#{o.id} · {o.store.name}</Text>{pendingOrderIds.has(o.id) && <Badge text={t('pendingSync')} tone="mute" />}</Row>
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
