import { Tabs } from 'expo-router';
import { useLang } from '../../lib/i18n';
import { BackButton, TabIcon, colors } from '../../lib/ui';

export default function MerchantTabs() {
  const { t } = useLang();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.ink, headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.ink, tabBarStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: t('orders'), tabBarIcon: ({ focused }) => <TabIcon name="active" focused={focused} /> }} />
      <Tabs.Screen name="products" options={{ title: t('products'), tabBarIcon: ({ focused }) => <TabIcon name="available" focused={focused} /> }} />
      <Tabs.Screen name="account" options={{ title: t('account'), tabBarIcon: ({ focused }) => <TabIcon name="account" focused={focused} /> }} />
      <Tabs.Screen name="product/new" options={{ href: null, title: t('addProduct'), headerLeft: () => <BackButton /> }} />
    </Tabs>
  );
}
