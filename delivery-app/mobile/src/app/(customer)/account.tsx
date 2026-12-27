import { useRouter } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { StampProgress } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useApi } from '../../lib/hooks';
import { useLang } from '../../lib/i18n';
import { Button, Card, Muted, Row, colors } from '../../lib/ui';

export default function Account() {
  const { user, logout } = useAuth();
  const { t } = useLang();
  const router = useRouter();
  const { data: stampsData } = useApi<{ stamps: StampProgress[] }>('/me/stamps');
  const stamps = stampsData?.stamps ?? [];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24 }}>
      <Card>
        <Text style={{ fontSize: 22, fontWeight: '800' }}>{user?.name}</Text>
        <Muted>{user?.email}</Muted>
        {user?.phone ? <Muted>{user.phone}</Muted> : null}
      </Card>
      <Text style={{ fontSize: 16, fontWeight: '800', marginTop: 8, marginBottom: 8 }}>{t('stampCardTitle')}</Text>
      {stamps.length === 0 ? (
        <Card><Muted>{t('noStampCards')}</Muted></Card>
      ) : (
        stamps.map((s) => (
          <Card key={s.store_id}>
            <Row>
              <Text style={{ fontWeight: '700' }}>{s.store_name}</Text>
              <Text style={{ color: colors.gold, fontWeight: '700' }}>{t('stampProgressCount').replace('{count}', String(s.count)).replace('{goal}', String(s.stamp_goal))}</Text>
            </Row>
            {s.count >= s.stamp_goal ? (
              <Text style={{ color: colors.ok, fontWeight: '700', marginTop: 4 }}>{t('stampProgressReached')}</Text>
            ) : null}
          </Card>
        ))
      )}
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('language')} onPress={() => router.push('/settings/language')} />
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('savedAddresses')} onPress={() => router.push('/settings/addresses')} />
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('support')} onPress={() => router.push('/settings/support')} />
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('trustSafety')} onPress={() => router.push('/settings/trust-safety')} />
      <View style={{ height: 8 }} />
      <Button kind="ghost" title={t('logout')} onPress={logout} />
      <View style={{ height: 24 }} />
      <Button kind="danger" title={t('deleteAccount')} onPress={() => router.push('/settings/delete-account')} />
    </ScrollView>
  );
}
