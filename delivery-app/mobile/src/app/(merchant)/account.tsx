import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { ApiError, StoreDetail, api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { isPalestinianPhone } from '../../lib/phone';
import { Button, Card, ErrorText, Field, Muted, Row, colors } from '../../lib/ui';

export default function MerchantAccount() {
  const { user, logout } = useAuth();
  const { t } = useLang();
  const router = useRouter();
  const storeId = user?.store_id ?? user?.restaurant_id ?? null;
  const { data, reload } = useApi<StoreDetail>(storeId ? `/stores/${storeId}` : null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Wave 3 (JWA-72/JWA-74): merchant-funded stamp card — stamp_goal null/empty
  // turns the card off for this store. Kept as text inputs so an empty goal
  // field can distinctly mean "disabled" rather than 0.
  const [stampGoal, setStampGoal] = useState('');
  const [stampReward, setStampReward] = useState('');
  const [stampErr, setStampErr] = useState<string | null>(null);
  const [stampSaved, setStampSaved] = useState(false);

  useEffect(() => { if (data?.store.phone) setPhone(data.store.phone); }, [data?.store.phone]);
  useEffect(() => {
    if (!data?.store) return;
    setStampGoal(data.store.stamp_goal != null ? String(data.store.stamp_goal) : '');
    setStampReward(data.store.stamp_reward_cents != null ? (data.store.stamp_reward_cents / 100).toFixed(2) : '');
  }, [data?.store.stamp_goal, data?.store.stamp_reward_cents]);

  const fail = (e: unknown) => setErr(errText(t, e instanceof ApiError ? e.code : 'unknown'));

  const toggleOpen = async (value: boolean) => {
    setErr(null); setBusy(true);
    try { await api('PATCH', `/stores/${storeId}`, { is_open: value }); await reload(); }
    catch (e) { fail(e); }
    setBusy(false);
  };
  const savePhone = async () => {
    if (!isPalestinianPhone(phone)) return setErr(errText(t, 'invalid_phone'));
    setErr(null); setBusy(true);
    try { await api('PATCH', `/stores/${storeId}`, { phone: phone.trim() }); await reload(); }
    catch (e) { fail(e); }
    setBusy(false);
  };
  const saveStampCard = async () => {
    setStampErr(null); setStampSaved(false);
    const trimmedGoal = stampGoal.trim();
    const goal = trimmedGoal === '' ? null : Number(trimmedGoal);
    if (goal !== null && (!Number.isInteger(goal) || goal < 3 || goal > 15)) return setStampErr(errText(t, 'validation'));
    const trimmedReward = stampReward.trim();
    const rewardCents = trimmedReward === '' ? null : Math.round(Number(trimmedReward) * 100);
    if (goal !== null && (rewardCents === null || !Number.isFinite(rewardCents) || rewardCents <= 0)) return setStampErr(errText(t, 'validation'));
    setBusy(true);
    // server/src/app.js: stamp_goal is nullable (turns the card off), but
    // stamp_reward_cents is not — only send it when there is an actual value,
    // never null, or the PATCH fails its own validation.
    const body: Record<string, number | null> = { stamp_goal: goal };
    if (rewardCents !== null) body.stamp_reward_cents = rewardCents;
    try { await api('PATCH', `/stores/${storeId}`, body); await reload(); setStampSaved(true); }
    catch (e) { setStampErr(e instanceof ApiError ? errText(t, e.code) : errText(t, 'unknown')); }
    setBusy(false);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24 }}>
      <Card>
        <Text style={{ fontSize: 22, fontWeight: '800' }}>{data?.store.name ?? user?.name}</Text>
        <Muted>{user?.email}</Muted>
      </Card>
      <Card>
        <Row>
          <Text style={{ fontWeight: '800' }}>{data?.store.is_open ? t('storeOpen') : t('storeClosed')}</Text>
          <Switch value={!!data?.store.is_open} onValueChange={toggleOpen} disabled={busy || !data} accessibilityLabel={t('storeOpen')} />
        </Row>
      </Card>
      <Card>
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 6 }}>{t('storePhone')}</Text>
        <TextInput value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel"
          style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink }} accessibilityLabel={t('storePhone')} />
        <View style={{ height: 8 }} />
        <Button title={t('save')} busy={busy} onPress={savePhone} />
      </Card>
      <Card>
        <Text style={{ fontSize: 16, fontWeight: '800', marginBottom: 10 }}>{t('stampCardTitle')}</Text>
        <Field label={t('stampGoalLabel')} hint={t('stampGoalHint')} value={stampGoal} onChangeText={setStampGoal} keyboardType="number-pad" />
        <Field label={t('stampRewardLabel')} hint={t('stampRewardHint')} value={stampReward} onChangeText={setStampReward} keyboardType="decimal-pad" />
        <ErrorText text={stampErr} />
        {stampSaved && !stampErr && <Muted>{t('stampCardSaved')}</Muted>}
        <View style={{ height: 8 }} />
        <Button title={t('save')} busy={busy} onPress={saveStampCard} />
      </Card>
      <ErrorText text={err} />
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('language')} onPress={() => router.push('/settings/language')} />
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('support')} onPress={() => router.push('/settings/support')} />
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('logout')} onPress={logout} />
    </ScrollView>
  );
}
