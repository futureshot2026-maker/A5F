import { ScrollView, Text } from 'react-native';
import { CourierCash, money } from '../../lib/api';
import { useApi } from '../../lib/hooks';
import { useLang } from '../../lib/i18n';
import { Card, Muted, Row, colors } from '../../lib/ui';

export default function CourierCashScreen() {
  const { t } = useLang();
  const { data } = useApi<CourierCash>('/courier/cash', 10000);
  const entries = data?.entries ?? [];
  return (
    <ScrollView style={{ backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16 }}>
      <Card style={{ borderColor: colors.gold, alignItems: 'center' }}>
        <Muted>{t('courierCashOutstanding')}</Muted>
        <Text style={{ fontSize: 32, fontWeight: '800', color: colors.ink, marginVertical: 4 }}>{money(data?.outstanding_cents ?? 0)}</Text>
      </Card>
      {entries.length === 0 ? <Muted>{t('courierCashNone')}</Muted> : null}
      {entries.map((e) => (
        <Card key={e.id}>
          <Row>
            <Text style={{ fontWeight: '700' }}>#{e.order_id}</Text>
            <Text style={{ fontWeight: '700' }}>{money(e.amount_cents)}</Text>
          </Row>
          <Muted>{e.collected_at}</Muted>
        </Card>
      ))}
    </ScrollView>
  );
}
