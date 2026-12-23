import { Link } from 'expo-router';
import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { errText, useLang } from '../../lib/i18n';
import { Button, ErrorText, Field, H1, Row, colors } from '../../lib/ui';

export default function Login() {
  const { login } = useAuth();
  const { t, lang, setLang } = useLang();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr(null);
    try { await login(email.trim(), password); } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusy(false);
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 72 }} keyboardShouldPersistTaps="handled">
        <Row style={{ marginBottom: 24, justifyContent: 'flex-end' }}>
          <Button kind="ghost" title={lang === 'ar' ? 'English' : 'العربية'} onPress={() => setLang(lang === 'ar' ? 'en' : 'ar')} />
        </Row>
        <Image source={require('../../../assets/splash-icon.png')} resizeMode="contain" style={{ width: 160, height: 160, alignSelf: 'center', marginBottom: 4 }} accessibilityLabel={t('appName')} />
        <Text style={{ fontSize: 32, fontWeight: '900', color: colors.gold, marginBottom: 4 }}>{t('appName')}</Text>
        <H1>{t('welcome')}</H1>
        <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <ErrorText text={err} />
        <Button title={t('login')} onPress={submit} busy={busy} disabled={!email || !password} />
        <Link href="/(auth)/register" style={{ marginTop: 20, textAlign: 'center', color: colors.ink, fontWeight: '700' }}><Text>{t('register')}</Text></Link>
        <View style={{ height: 8 }} />
        <Link href="/settings/support" style={{ textAlign: 'center', color: colors.mute, fontWeight: '600' }}><Text>{t('support')}</Text></Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
