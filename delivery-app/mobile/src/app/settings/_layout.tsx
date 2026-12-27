import { Stack } from 'expo-router';
import { useLang } from '../../lib/i18n';
import { BackButton, colors } from '../../lib/ui';

export default function SettingsLayout() {
  const { t } = useLang();
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.ink, headerShadowVisible: false, headerBackVisible: false, headerLeft: () => <BackButton /> }}>
      <Stack.Screen name="language" options={{ title: t('language') }} />
      <Stack.Screen name="addresses" options={{ title: t('savedAddresses') }} />
      <Stack.Screen name="delete-account" options={{ title: t('deleteAccount') }} />
      <Stack.Screen name="support" options={{ title: t('support') }} />
      <Stack.Screen name="trust-safety" options={{ title: t('trustSafety') }} />
    </Stack>
  );
}
