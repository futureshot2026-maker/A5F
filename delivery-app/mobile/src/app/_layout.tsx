import { Slot, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { I18nManager, View, ActivityIndicator } from 'react-native';
import { AuthProvider, useAuth } from '../lib/auth';
import { CartProvider } from '../lib/cart';
import { isRTL } from '../lib/i18n';
import { colors } from '../lib/ui';

if (I18nManager.isRTL !== isRTL) { I18nManager.allowRTL(isRTL); I18nManager.forceRTL(isRTL); }

function Gate() {
  const { user, ready } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    const group = segments[0];
    if (!user && group !== '(auth)') router.replace('/(auth)/login');
    else if (user && group === '(auth)') router.replace(user.role === 'courier' ? '/(courier)' : '/(customer)');
    else if (user?.role === 'courier' && group === '(customer)') router.replace('/(courier)');
    else if (user && user.role !== 'courier' && group === '(courier)') router.replace('/(customer)');
  }, [user, ready, segments]);
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}><ActivityIndicator /></View>;
  return <Slot />;
}
export default function Root() {
  return <AuthProvider><CartProvider><Gate /></CartProvider></AuthProvider>;
}
