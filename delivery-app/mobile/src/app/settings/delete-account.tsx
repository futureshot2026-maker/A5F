import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { errText, useLang } from '../../lib/i18n';
import { Button, Card, ErrorText, Muted, colors } from '../../lib/ui';

export default function DeleteAccountScreen() {
  const { t } = useLang();
  const { logout } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const doDelete = async () => {
    setBusy(true); setErr(null);
    try {
      await api('DELETE', '/me');
      await logout();
      router.replace('/(auth)/login');
    } catch (e) {
      setErr(errText(t, e instanceof ApiError ? e.code : 'unknown'));
      setBusy(false);
    }
  };

  const confirm = () => {
    Alert.alert(t('deleteAccountConfirmTitle'), t('deleteAccountConfirmBody'), [
      { text: t('back'), style: 'cancel' },
      { text: t('deleteAccountButton'), style: 'destructive', onPress: doDelete },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24 }}>
      <Card>
        <Text style={{ fontSize: 16, fontWeight: '700', marginBottom: 8 }}>{t('deleteAccountTitle')}</Text>
        <Muted>{t('deleteAccountBody')}</Muted>
      </Card>
      <ErrorText text={err} />
      <Button kind="danger" title={t('deleteAccountButton')} onPress={confirm} busy={busy} />
    </View>
  );
}
