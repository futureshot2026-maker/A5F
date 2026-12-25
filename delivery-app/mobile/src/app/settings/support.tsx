import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { errText, useLang } from '../../lib/i18n';
import { SUPPORT_WHATSAPP_NUMBER, openWhatsAppSupport } from '../../lib/support';
import { Button, Card, ErrorText, Field, Muted, colors } from '../../lib/ui';

type Category = 'abuse' | 'support' | 'bug' | 'other';
const CATEGORIES: Category[] = ['support', 'abuse', 'bug', 'other'];
const LABEL_KEY: Record<Category, string> = { abuse: 'reportCategoryAbuse', support: 'reportCategorySupport', bug: 'reportCategoryBug', other: 'reportCategoryOther' };

export default function SupportScreen() {
  const { t } = useLang();
  const { user } = useAuth();
  const [category, setCategory] = useState<Category>('support');
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const send = async () => {
    setBusy(true); setErr(null);
    try {
      await api('POST', '/reports', { category, message: message.trim(), contact_email: !user && email.trim() ? email.trim() : undefined });
      setSent(true); setMessage('');
    } catch (e) { setErr(errText(t, e instanceof ApiError ? e.code : 'unknown')); }
    setBusy(false);
  };

  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24 }} keyboardShouldPersistTaps="handled">
      {SUPPORT_WHATSAPP_NUMBER ? (
        <Card>
          <Text style={{ fontSize: 16, fontWeight: '700', marginBottom: 8 }}>{t('supportWhatsappTitle')}</Text>
          <Muted>{t('supportWhatsappBody')}</Muted>
          <Button title={t('supportWhatsappButton')} onPress={() => openWhatsAppSupport()} style={{ marginTop: 10 }} />
        </Card>
      ) : null}
      <Card>
        <Text style={{ fontSize: 16, fontWeight: '700', marginBottom: 8 }}>{t('supportTitle')}</Text>
        <Muted>{t('supportBody')}</Muted>
      </Card>
      <Text style={{ fontWeight: '600', marginBottom: 6 }}>{t('reportCategory')}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {CATEGORIES.map((c) => (
          <Button key={c} kind={category === c ? 'primary' : 'ghost'} title={t(LABEL_KEY[c])} onPress={() => setCategory(c)} />
        ))}
      </View>
      <Field label={t('reportMessage')} value={message} onChangeText={setMessage} multiline numberOfLines={5} style={{ minHeight: 100, textAlignVertical: 'top' }} />
      {!user && <Field label={t('reportContactEmail')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />}
      <ErrorText text={err} />
      {sent && <Muted>{t('reportSent')}</Muted>}
      <Button title={t('reportSend')} onPress={send} busy={busy} disabled={message.trim().length < 3 || (!user && !email.trim())} />
    </ScrollView>
  );
}
