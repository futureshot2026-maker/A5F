import { useRouter } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, TextInputProps, View, ViewStyle } from 'react-native';
import { useLang } from './i18n';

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
export function Field(props: TextInputProps & { label: string; hint?: string }) {
  const { isRTL } = useLang();
  const { hint, style, ...rest } = props;
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={s.label}>{props.label}</Text>
      <TextInput placeholderTextColor={colors.mute} {...rest} style={[s.input, { textAlign: isRTL ? 'right' : 'left', writingDirection: isRTL ? 'rtl' : 'ltr' }, style]} accessibilityLabel={props.label} />
      {hint ? <Muted>{hint}</Muted> : null}
    </View>
  );
}
export const Card = ({ children, style }: { children: React.ReactNode; style?: ViewStyle }) => <View style={[s.card, style]}>{children}</View>;
export const H1 = ({ children }: { children: React.ReactNode }) => <Text style={s.h1}>{children}</Text>;
export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={{ color: colors.mute, fontSize: 13 }}>{children}</Text>;
export const ErrorText = ({ text }: { text: string | null }) => (text ? <Text style={{ color: colors.danger, marginVertical: 8 }} accessibilityRole="alert">{text}</Text> : null);
export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  const { isRTL } = useLang();
  return <View style={[{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between' }, style]}>{children}</View>;
}

// Screen header back control. Expo Router keeps its own navigation history even
// across sibling screens (e.g. href:null detail routes inside a Tabs navigator),
// so router.back() returns to the previous screen regardless of navigator type.
export function BackButton({ onPress }: { onPress?: () => void }) {
  const router = useRouter();
  const { isRTL, t } = useLang();
  return (
    <Pressable onPress={onPress ?? (() => router.back())} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('back')}
      style={{ paddingHorizontal: 12, paddingVertical: 6, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: 22, color: colors.ink, fontWeight: '700' }}>{isRTL ? '→' : '←'}</Text>
    </Pressable>
  );
}

// No photography/stock-image assets (avoids copyright issues): tab and cuisine
// marks are plain emoji glyphs, tinted by active state instead of swapped icon sets.
const TAB_GLYPH: Record<string, string> = { restaurants: '🍽️', cart: '🛒', orders: '📦', account: '👤', available: '📋', active: '🛵' };
export function TabIcon({ name, focused }: { name: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.45 }}>{TAB_GLYPH[name] ?? '•'}</Text>;
}

const CUISINE_GLYPH: [RegExp, string][] = [
  [/falafel|فلافل/i, '🧆'], [/shawarma|شاورما/i, '🥙'], [/maqluba|مقلوبة/i, '🍚'], [/knafeh|كنافة/i, '🧀'],
  [/mansaf|منسف/i, '🍲'], [/pizza|بيتزا/i, '🍕'], [/burger|برغر/i, '🍔'], [/grill|مشاوي/i, '🍢'], [/sweet|حلويات/i, '🍮'],
];
export const cuisineGlyph = (cuisine: string) => CUISINE_GLYPH.find(([re]) => re.test(cuisine))?.[1] ?? '🍴';

export function GlyphBadge({ glyph, size = 44 }: { glyph: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.5 }}>{glyph}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  btn: { minHeight: 48, borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  btnText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.line, marginBottom: 12 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink, marginBottom: 12 },
});
