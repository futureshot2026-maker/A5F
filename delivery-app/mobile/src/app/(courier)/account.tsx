import { Text, View } from 'react-native';
import { useAuth } from '../../lib/auth';
import { t } from '../../lib/i18n';
import { Button, Muted, colors } from '../../lib/ui';

export default function Account() {
  const { user, logout } = useAuth();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24 }}>
      <Text style={{ fontSize: 22, fontWeight: '800' }}>{user?.name}</Text>
      <Muted>{user?.email}</Muted>
      <View style={{ height: 24 }} />
      <Button title={t('logout')} kind="ghost" onPress={logout} />
    </View>
  );
}
