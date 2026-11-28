// Small styled building blocks shared by all screens.
import { ReactNode } from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle, ActivityIndicator, TextStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fuel, Wrench, ShoppingBag, Banknote, LucideIcon } from 'lucide-react-native';
import { colors, fonts, radius, type } from '../theme';
import type { LogType } from '../db/queries';

export function Screen({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <SafeAreaView edges={['top']} style={[{ flex: 1, backgroundColor: colors.bg }, style]}>
      {children}
    </SafeAreaView>
  );
}

export function ScreenHeader({ title, subtitle, eyebrow, right }: { title: string; subtitle?: string; eyebrow?: string; right?: ReactNode }) {
  return (
    <View style={s.header}>
      <View style={{ flex: 1, gap: 2 }}>
        {!!eyebrow && <Text style={type.small}>{eyebrow}</Text>}
        <Text style={type.title} numberOfLines={1}>{title}</Text>
        {!!subtitle && <Text style={type.small}>{subtitle}</Text>}
      </View>
      {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>{right}</View> : null}
    </View>
  );
}

export function Card({ children, style, tone = 'default' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'default' | 'danger' | 'ok' }) {
  const toneStyle = tone === 'danger' ? { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder }
    : tone === 'ok' ? { backgroundColor: colors.okBg, borderColor: colors.okBorder } : null;
  return <View style={[s.card, toneStyle, style]}>{children}</View>;
}

export function SectionTitle({ children, right, color }: { children: ReactNode; right?: ReactNode; color?: string }) {
  return (
    <View style={s.sectionRow}>
      <Text style={[type.section, color ? { color } : null]}>{children}</Text>
      {right}
    </View>
  );
}

export function Chip({ label, selected, onPress, dashed, icon }: { label: string; selected?: boolean; onPress?: () => void; dashed?: boolean; icon?: ReactNode }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      style={[s.chip, selected ? s.chipOn : null, dashed ? s.chipDashed : null]}
    >
      {icon}
      <Text style={[s.chipText, selected ? { color: colors.bg } : dashed ? { color: colors.muted } : null]}>{label}</Text>
    </Pressable>
  );
}

type BtnProps = { label: string; onPress?: () => void; icon?: ReactNode; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; textStyle?: StyleProp<TextStyle>; accessibilityLabel?: string };

export function PrimaryButton({ label, onPress, icon, loading, disabled, style }: BtnProps) {
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button"
      style={({ pressed }) => [s.primary, (disabled || loading) && { opacity: 0.6 }, pressed && { opacity: 0.85 }, style]}>
      {loading ? <ActivityIndicator color={colors.onAccent} /> : icon}
      <Text style={s.primaryText}>{label}</Text>
    </Pressable>
  );
}

export function GhostButton({ label, onPress, icon, loading, disabled, style, textStyle, accessibilityLabel }: BtnProps) {
  return (
    <Pressable onPress={onPress} disabled={disabled || loading} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [s.ghost, (disabled || loading) && { opacity: 0.6 }, pressed && { backgroundColor: colors.chip }, style]}>
      {loading ? <ActivityIndicator color={colors.text} size="small" /> : icon}
      {!!label && <Text style={[s.ghostText, textStyle]}>{label}</Text>}
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label }: { icon: ReactNode; onPress?: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.iconBtn, pressed && { backgroundColor: colors.chip }]}>
      {icon}
    </Pressable>
  );
}

export function ProgressBar({ value, color = colors.accent, track = colors.border }: { value: number; color?: string; track?: string }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height: '100%', backgroundColor: color }} />
    </View>
  );
}

export function Pill({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <View style={{ height: 26, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: bg, justifyContent: 'center' }}>
      <Text style={{ fontFamily: fonts.bold, fontSize: 12, color }}>{label}</Text>
    </View>
  );
}

export const CATEGORY: Record<LogType, { label: string; color: string; bg: string; Icon: LucideIcon }> = {
  refuel: { label: 'Fuel', color: colors.fuel, bg: colors.fuelBg, Icon: Fuel },
  maintenance: { label: 'Service', color: colors.service, bg: colors.serviceBg, Icon: Wrench },
  accessory: { label: 'Gear', color: colors.gear, bg: colors.gearBg, Icon: ShoppingBag },
  expense: { label: 'Other', color: colors.other, bg: colors.otherBg, Icon: Banknote },
};

export function CategoryIcon({ type: t, size = 40 }: { type: LogType; size?: number }) {
  const c = CATEGORY[t];
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
      <c.Icon size={size * 0.48} color={c.color} strokeWidth={2} />
    </View>
  );
}

export const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 12 },
  card: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, padding: 14 },
  sectionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 },
  chip: { height: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipDashed: { borderStyle: 'dashed', borderColor: '#3A404A' },
  chipText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  primary: { height: 54, borderRadius: 16, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18 },
  primaryText: { fontFamily: fonts.bold, fontSize: 16, color: colors.onAccent },
  ghost: { minHeight: 40, borderRadius: 12, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 14 },
  ghostText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  iconBtn: { width: 44, height: 44, borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  listCard: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.lg, overflow: 'hidden' },
});
