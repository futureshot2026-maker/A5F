import { Tabs } from 'expo-router';
import { useLang } from '../../lib/i18n';
import { TabIcon, colors } from '../../lib/ui';

export default function CourierTabs() {
  const { t } = useLang();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.ink, headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.ink, tabBarStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: t('orders'), tabBarIcon: ({ focused }) => <TabIcon name="active" focused={focused} /> }} />
      <Tabs.Screen name="cash" options={{ title: t('courierCashTab'), tabBarIcon: ({ focused }) => <TabIcon name="cashBalance" focused={focused} /> }} />
      <Tabs.Screen name="account" options={{ title: t('account'), tabBarIcon: ({ focused }) => <TabIcon name="account" focused={focused} /> }} />
    </Tabs>
  );
}
