import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { ApiError, StoreDetail, api } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { errText, useLang } from '../../lib/i18n';
import { isPalestinianPhone } from '../../lib/phone';
import { Button, Card, ErrorText, Muted, Row, colors } from '../../lib/ui';

export default function MerchantAccount() {
  const { user, logout } = useAuth();
  const { t } = useLang();
  const router = useRouter();
  const storeId = user?.store_id ?? user?.restaurant_id ?? null;
  const { data, reload } = useApi<StoreDetail>(storeId ? `/stores/${storeId}` : null);
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (data?.store.phone) setPhone(data.store.phone); }, [data?.store.phone]);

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
