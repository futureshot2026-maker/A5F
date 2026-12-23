import { Tabs } from 'expo-router';
import { useLang } from '../../lib/i18n';
import { BackButton, TabIcon, colors } from '../../lib/ui';
import { useCart } from '../../lib/cart';

export default function CustomerTabs() {
  const { count } = useCart();
  const { t } = useLang();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.ink, headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.ink, tabBarStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: t('restaurants'), tabBarLabel: t('restaurants'), tabBarIcon: ({ focused }) => <TabIcon name="restaurants" focused={focused} /> }} />
      <Tabs.Screen name="cart" options={{ title: t('cart'), tabBarBadge: count || undefined, tabBarIcon: ({ focused }) => <TabIcon name="cart" focused={focused} /> }} />
      <Tabs.Screen name="orders" options={{ title: t('orders'), tabBarIcon: ({ focused }) => <TabIcon name="orders" focused={focused} /> }} />
      <Tabs.Screen name="account" options={{ title: t('account'), tabBarIcon: ({ focused }) => <TabIcon name="account" focused={focused} /> }} />
      <Tabs.Screen name="restaurant/[id]" options={{ href: null, title: '', headerLeft: () => <BackButton /> }} />
      <Tabs.Screen name="order/[id]" options={{ href: null, title: t('tracking'), headerLeft: () => <BackButton /> }} />
    </Tabs>
  );
}
