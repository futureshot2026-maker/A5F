import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle, ActivityIndicator } from 'react-native';
import { isRTL } from './i18n';

export const colors = { bg: '#F7F4EE', ink: '#16160F', gold: '#C98A2B', card: '#FFFFFF', line: '#E4DED2', mute: '#6B6A60', danger: '#B3261E', ok: '#2E7D32' };

export function Button({ title, onPress, kind = 'primary', disabled, busy, style }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger'; disabled?: boolean; busy?: boolean; style?: ViewStyle }) {
  const bg = kind === 'primary' ? colors.ink : kind === 'danger' ? colors.danger : 'transparent';
  const fg = kind === 'ghost' ? colors.ink : '#fff';
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || busy}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, borderColor: kind === 'ghost' ? colors.ink : bg, opacity: disabled ? 0.4 : pressed ? 0.8 : 1 }, style]}>
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}
export function Field(props: TextInputProps & { label: string }) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{props.label}</Text>
      <TextInput placeholderTextColor={colors.mute} {...props} style={[s.input, { textAlign: isRTL ? 'right' : 'left' }]} accessibilityLabel={props.label} />
    </View>
  );
}
export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => <View style={[s.card, style]}>{children}</View>;
export const H1 = ({ children }: { children: React.ReactNode }) => <Text style={s.h1}>{children}</Text>;
export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={{ color: colors.mute, fontSize: 13 }}>{children}</Text>;
export const ErrorText = ({ text }: { text: string | null }) => (text ? <Text style={{ color: colors.danger, marginVertical: 8 }} accessibilityRole="alert">{text}</Text> : null);
export const Row = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>{children}</View>;

const s = StyleSheet.create({
  btn: { minHeight: 48, borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  btnText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.line, marginBottom: 12 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink, marginBottom: 12 },
});
