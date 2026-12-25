import { useRouter } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';
import { useLang } from '../../lib/i18n';
import { Button, Card, Muted, colors } from '../../lib/ui';

function Item({ title, body }: { title: string; body: string }) {
  return (
    <Card>
      <Text style={{ fontWeight: '700', marginBottom: 4 }}>{title}</Text>
      <Muted>{body}</Muted>
    </Card>
  );
}

// Lists only features that actually exist in the shipped app/server today
// (per WAVE1_BRIEF.md) — delivery code, COD limits, age/prescription rules,
// account deletion, reports. Do not add a bullet here before it ships.
export default function TrustSafetyScreen() {
  const { t } = useLang();
  const router = useRouter();
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 24 }}>
      <Card>
        <Text style={{ fontSize: 16, fontWeight: '700', marginBottom: 8 }}>{t('trustSafetyTitle')}</Text>
        <Muted>{t('trustSafetyIntro')}</Muted>
      </Card>
      <View style={{ height: 8 }} />
      <Item title={t('trustSafetyDeliveryCodeTitle')} body={t('trustSafetyDeliveryCodeBody')} />
      <View style={{ height: 8 }} />
      <Item title={t('trustSafetyCodLimitTitle')} body={t('trustSafetyCodLimitBody')} />
      <View style={{ height: 8 }} />
      <Item title={t('trustSafetyAgeRxTitle')} body={t('trustSafetyAgeRxBody')} />
      <View style={{ height: 8 }} />
      <Item title={t('trustSafetyAccountDeletionTitle')} body={t('trustSafetyAccountDeletionBody')} />
      <Button kind="ghost" title={t('trustSafetyManageAccount')} onPress={() => router.push('/settings/delete-account')} />
      <View style={{ height: 8 }} />
      <Item title={t('trustSafetyReportsTitle')} body={t('trustSafetyReportsBody')} />
      <Button kind="ghost" title={t('trustSafetyOpenSupport')} onPress={() => router.push('/settings/support')} />
    </ScrollView>
  );
}
