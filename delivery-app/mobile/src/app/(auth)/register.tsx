import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ApiError } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { errText, useLang } from '../../lib/i18n';
import { isPalestinianPhone } from '../../lib/phone';
import { Button, ErrorText, Field, H1, colors } from '../../lib/ui';

export default function Register() {
  const { register } = useAuth();
  const { t } = useLang();
  const [role, setRole] = useState<'customer' | 'courier'>('customer');
  const [name, setName] = useState(''); const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [phone, setPhone] = useState('');
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const phoneOk = isPalestinianPhone(phone);
  const submit = async () => {
    if (!phoneOk) { setErr(errText(t, 'invalid_phone')); return; }
    setBusy(true); setErr(null);
    try { await register({ name: name.trim(), email: email.trim(), password, phone: phone.trim(), role }); } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusy(false);
  };
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24, paddingTop: 72 }} keyboardShouldPersistTaps="handled">
      <H1>{t('register')}</H1>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
        <Button style={{ flex: 1 }} kind={role === 'customer' ? 'primary' : 'ghost'} title={t('iAmCustomer')} onPress={() => setRole('customer')} />
        <Button style={{ flex: 1 }} kind={role === 'courier' ? 'primary' : 'ghost'} title={t('iAmCourier')} onPress={() => setRole('courier')} />
      </View>
      <Field label={t('name')} value={name} onChangeText={setName} />
      <Field label={t('email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Field label={t('phone')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" hint={t('phoneHint')} />
      <Field label={t('password')} value={password} onChangeText={setPassword} secureTextEntry />
      <ErrorText text={err} />
      <Button title={t('register')} onPress={submit} busy={busy} disabled={!name || !email || password.length < 8 || !phoneOk} />
    </ScrollView>
  );
}
