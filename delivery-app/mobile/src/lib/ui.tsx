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
const TAB_GLYPH: Record<string, string> = { restaurants: '🍽️', categories: '🗂️', cart: '🛒', orders: '📦', account: '👤', available: '📋', active: '🛵', cashBalance: '💰' };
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

// Quantity stepper. `step` lets callers offer 0.5 steps for kg/l products
// (SPEC_MULTISTORE.md) while piece/g/ml products use whole-number steps of 1.
// `min` is the floor decrementing stops at — pass 0 (e.g. a cart line) to let the
// caller treat reaching 0 as "remove this line"; pass one step (e.g. a product's
// pre-add picker) to stop at the smallest orderable quantity instead.
export function Stepper({ value, step = 1, min = step, max = Infinity, onChange }: { value: number; step?: number; min?: number; max?: number; onChange: (v: number) => void }) {
  const { isRTL } = useLang();
  const dec = () => onChange(Math.max(min, Math.round((value - step) * 1000) / 1000));
  const inc = () => onChange(Math.min(max, Math.round((value + step) * 1000) / 1000));
  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}>
      <Pressable accessibilityRole="button" onPress={dec} hitSlop={8} style={s.stepBtn}><Text style={s.stepBtnText}>−</Text></Pressable>
      <Text style={{ minWidth: 32, textAlign: 'center', fontWeight: '700' }}>{value}</Text>
      <Pressable accessibilityRole="button" onPress={inc} hitSlop={8} style={s.stepBtn}><Text style={s.stepBtnText}>+</Text></Pressable>
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={[s.chip, selected && { backgroundColor: colors.ink, borderColor: colors.ink }]}>
      <Text style={{ color: selected ? '#fff' : colors.ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function Checkbox({ label, checked, onPress }: { label: string; checked: boolean; onPress: () => void }) {
  const { isRTL } = useLang();
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={onPress}
      style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 10, paddingVertical: 8, minHeight: 44 }}>
      <View style={[s.checkbox, checked && { backgroundColor: colors.ink }]}>{checked ? <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>✓</Text> : null}</View>
      <Text style={{ flex: 1, color: colors.ink }}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ text, tone = 'mute' }: { text: string; tone?: 'mute' | 'danger' | 'gold' | 'ok' }) {
  const bg = tone === 'danger' ? colors.danger : tone === 'gold' ? colors.gold : tone === 'ok' ? colors.ok : colors.line;
  const fg = tone === 'mute' ? colors.ink : '#fff';
  return <View style={{ backgroundColor: bg, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' }}><Text style={{ color: fg, fontSize: 12, fontWeight: '700' }}>{text}</Text></View>;
}

const s = StyleSheet.create({
  btn: { minHeight: 48, borderRadius: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  btnText: { fontSize: 16, fontWeight: '700' },
  label: { fontSize: 13, fontWeight: '600', color: colors.ink, marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.line, borderRadius: 10, padding: 12, fontSize: 16, color: colors.ink },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.line, marginBottom: 12 },
  h1: { fontSize: 26, fontWeight: '800', color: colors.ink, marginBottom: 12 },
  stepBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 18, fontWeight: '800', color: colors.ink, lineHeight: 20 },
  chip: { borderWidth: 1.5, borderColor: colors.line, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, marginEnd: 8, marginBottom: 8 },
  checkbox: { width: 24, height: 24, borderRadius: 6, borderWidth: 1.5, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});
