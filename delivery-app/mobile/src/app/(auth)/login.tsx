import { Link } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text } from 'react-native';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { errText, t } from '../../lib/i18n';
import { Button, ErrorText, Field, H1, colors } from '../../lib/ui';

export default function Login() {
  const { login } = useAuth();
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true); setErr(null);
    try { await login(email.trim(), password); } catch (e) { setErr(errText(e instanceof ApiError ? e.code : 'unknown')); }
    setBusy(false);
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 96 }} keyboardShouldPersistTaps="handled">
        <H1>{t('welcome')}</H1>
        <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <ErrorText text={err} />
        <Button title={t('login')} onPress={submit} busy={busy} disabled={!email || !password} />
        <Link href="/(auth)/register" style={{ marginTop: 20, textAlign: 'center', color: colors.ink, fontWeight: '700' }}><Text>{t('register')}</Text></Link>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
