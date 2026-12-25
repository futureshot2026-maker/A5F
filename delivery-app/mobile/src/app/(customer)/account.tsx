import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { useLang } from '../../lib/i18n';
import { Button, Card, Muted, colors } from '../../lib/ui';

export default function Account() {
  const { user, logout } = useAuth();
  const { t } = useLang();
  const router = useRouter();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24 }}>
      <Card>
        <Text style={{ fontSize: 22, fontWeight: '800' }}>{user?.name}</Text>
        <Muted>{user?.email}</Muted>
        {user?.phone ? <Muted>{user.phone}</Muted> : null}
      </Card>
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
    </View>
  );
}
