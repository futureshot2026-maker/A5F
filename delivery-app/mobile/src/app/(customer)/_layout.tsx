import { Tabs } from 'expo-router';
import { t } from '../../lib/i18n';
import { colors } from '../../lib/ui';
import { useCart } from '../../lib/cart';

export default function CustomerTabs() {
  const { count } = useCart();
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.ink, headerStyle: { backgroundColor: colors.bg }, tabBarStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="index" options={{ title: t('restaurants'), tabBarLabel: t('restaurants') }} />
      <Tabs.Screen name="cart" options={{ title: t('cart'), tabBarBadge: count || undefined }} />
      <Tabs.Screen name="orders" options={{ title: t('orders') }} />
      <Tabs.Screen name="account" options={{ title: t('account') }} />
      <Tabs.Screen name="restaurant/[id]" options={{ href: null, title: '' }} />
      <Tabs.Screen name="order/[id]" options={{ href: null, title: t('tracking') }} />
    </Tabs>
  );
}
