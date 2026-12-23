import { Text, View } from 'react-native';
import { useLang } from '../../lib/i18n';
import { Button, Card, Muted, colors } from '../../lib/ui';

export default function LanguageScreen() {
  const { lang, setLang, t } = useLang();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, padding: 24 }}>
      <Card>
        <Text style={{ fontSize: 16, fontWeight: '700', marginBottom: 12 }}>{t('language')}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          <Button style={{ flex: 1 }} kind={lang === 'ar' ? 'primary' : 'ghost'} title={t('languageArabic')} onPress={() => setLang('ar')} />
          <Button style={{ flex: 1 }} kind={lang === 'en' ? 'primary' : 'ghost'} title={t('languageEnglish')} onPress={() => setLang('en')} />
        </View>
        <Muted>{t('languageSaved')}</Muted>
      </Card>
    </View>
  );
}
