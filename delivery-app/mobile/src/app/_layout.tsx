import { Slot, useRouter, useSegments } from 'expo-router';
import { useEffect } from 'react';
import { View, ActivityIndicator } from 'react-native';
import { AuthProvider, useAuth } from '../lib/auth';
import { CartProvider } from '../lib/cart';
import { LanguageProvider } from '../lib/i18n';
import { colors } from '../lib/ui';

function Gate() {
  const { user, ready } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  useEffect(() => {
    if (!ready) return;
    const group = segments[0];
    // 'settings' (language, support/report) stays reachable before login too.
    // 'restaurant' is the v1 role name for the same account kind v2 calls 'merchant' (see api.ts Role).
    const homeGroup = (role: string) => (role === 'courier' ? '(courier)' : role === 'merchant' || role === 'restaurant' ? '(merchant)' : '(customer)');
    if (!user && group !== '(auth)' && group !== 'settings') router.replace('/(auth)/login');
    else if (user && group === '(auth)') router.replace(`/${homeGroup(user.role)}`);
    else if (user && group !== 'settings' && group !== homeGroup(user.role)) router.replace(`/${homeGroup(user.role)}`);
  }, [user, ready, segments]);
  if (!ready) return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}><ActivityIndicator /></View>;
  return <Slot />;
}
export default function Root() {
  return <LanguageProvider><AuthProvider><CartProvider><Gate /></CartProvider></AuthProvider></LanguageProvider>;
}
