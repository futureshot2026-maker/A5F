import { useEffect, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { SavedAddress, MAX_SAVED_ADDRESSES, addSavedAddress, deleteSavedAddress, getSavedAddresses } from '../../lib/addresses';
import { FALLBACK, useLocation } from '../../lib/hooks';
import { useLang } from '../../lib/i18n';
import { Button, Card, ErrorText, Field, Muted, Row, colors } from '../../lib/ui';

export default function Addresses() {
  const { t, isRTL } = useLang();
  const { loc } = useLocation();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [label, setLabel] = useState('');
  const [line, setLine] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { getSavedAddresses().then(setAddresses); }, []);

  const atLimit = addresses.length >= MAX_SAVED_ADDRESSES;

  const add = async () => {
    setErr(null); setBusy(true);
    const pos = loc ?? FALLBACK;
    const next = await addSavedAddress({ label: label.trim(), line: line.trim(), lat: pos.lat, lng: pos.lng });
    setBusy(false);
    if (!next) { setErr(t('savedAddressLimitReached')); return; }
    setAddresses(next); setLabel(''); setLine('');
  };

  const remove = (a: SavedAddress) => {
    Alert.alert(t('deleteAddressConfirmTitle'), a.label, [
      { text: t('switchStoreCancel'), style: 'cancel' },
      { text: t('deleteAddress'), style: 'destructive', onPress: async () => setAddresses(await deleteSavedAddress(a.id)) },
    ]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        contentContainerStyle={{ padding: 16 }}
        data={addresses}
        keyExtractor={(a) => a.id}
        ListEmptyComponent={<Muted>{t('noSavedAddresses')}</Muted>}
        renderItem={({ item }) => (
          <Card>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700' }}>{item.label}</Text>
                <Muted>{item.line}</Muted>
              </View>
              <Button kind="danger" title={t('deleteAddress')} onPress={() => remove(item)} />
            </Row>
          </Card>
        )}
        ListFooterComponent={
          <Card>
            <Text style={{ fontWeight: '700', marginBottom: 8, textAlign: isRTL ? 'right' : 'left' }}>{t('addAddress')}</Text>
            {atLimit ? (
              <Muted>{t('savedAddressLimitReached')}</Muted>
            ) : (
              <>
                <Field label={t('addressLabel')} value={label} onChangeText={setLabel} placeholder={t('addressLabelHint')} />
                <Field label={t('addressLine')} value={line} onChangeText={setLine} />
                <Muted>{t('addressUsesCurrentLocation')}</Muted>
                <View style={{ height: 8 }} />
                <ErrorText text={err} />
                <Button title={t('save')} onPress={add} busy={busy} disabled={label.trim().length < 1 || line.trim().length < 3} />
              </>
            )}
          </Card>
        }
      />
    </View>
  );
}
