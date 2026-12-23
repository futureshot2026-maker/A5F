import { Tabs } from 'expo-router';
import { t } from '../../lib/i18n';
import { colors } from '../../lib/ui';

export default function CourierTabs() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.ink, headerStyle: { backgroundColor: colors.bg }, tabBarStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: t('orders') }} />
      <Tabs.Screen name="account" options={{ title: t('account') }} />
    </Tabs>
  );
}
