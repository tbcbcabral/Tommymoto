// Shared shell and fields for the add/edit entry screens.
import { ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput as RNTextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { getOdometerNeighbors } from '../../db/queries';
import { isValidISODate, sanitizeIntInput, todayISO } from '../../lib/forms';
import { formatNumber } from '../../lib/utils';
import { colors, fonts, radius, type } from '../../theme';
import { Chip, PrimaryButton, Screen } from '../ui';

// Browsers draw their own focus ring inside our already-highlighted boxes; hide it.
export const noWebOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

export type EntryKind = 'refuel' | 'maintenance' | 'accessory' | 'expense';

const ENTRY_TABS: { kind: EntryKind; label: string; route: string }[] = [
  { kind: 'refuel', label: 'Refuel', route: '/add-refuel' },
  { kind: 'maintenance', label: 'Service', route: '/add-maintenance' },
  { kind: 'accessory', label: 'Gear', route: '/add-accessory' },
  { kind: 'expense', label: 'Other', route: '/add-expense' },
];

/**
 * Entry screen: close button + title, type tabs (new entries only), scrolling body,
 * and a Save button pinned to the bottom.
 */
export function FormScreen({ title, kind, vehicleId, saveLabel, onSave, saving, children }: {
  title: string;
  /** Shows the Refuel/Service/Gear/Other switcher when set (i.e. when creating). */
  kind?: EntryKind;
  vehicleId?: string;
  saveLabel?: string;
  onSave?: () => void;
  saving?: boolean;
  children: ReactNode;
}) {
  return (
    <Screen>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
          <X size={22} color={colors.text} />
        </Pressable>
        <Text style={[type.h2, { flex: 1 }]} numberOfLines={1}>{title}</Text>
      </View>
      {kind && (
        <View accessibilityRole="tablist" style={styles.tabs}>
          {ENTRY_TABS.map(t => {
            const on = t.kind === kind;
            return (
              <Pressable
                key={t.kind}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => !on && router.replace({ pathname: t.route as any, params: vehicleId ? { vehicleId } : undefined })}
                style={[styles.tab, on && { backgroundColor: colors.accent }]}
              >
                <Text style={{ fontFamily: on ? fonts.bold : fonts.semibold, fontSize: 13, color: on ? colors.onAccent : colors.textSoft }}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.body}
        enableOnAndroid
        enableAutomaticScroll
        extraScrollHeight={100}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </KeyboardAwareScrollView>
      {onSave && (
        <View style={styles.footer}>
          <PrimaryButton label={saveLabel ?? 'Save'} onPress={onSave} loading={saving} />
        </View>
      )}
    </Screen>
  );
}

export function NoVehiclesMessage() {
  return (
    <FormScreen title="New entry">
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 40 }}>
        <Text style={type.h2}>No vehicles yet</Text>
        <Text style={type.small}>Add a vehicle in the Garage first.</Text>
        <PrimaryButton label="Add vehicle" onPress={() => router.replace('/add-vehicle')} />
      </View>
    </FormScreen>
  );
}

/** Label above a field, in the form's quiet style. */
export function FieldLabel({ children }: { children: ReactNode }) {
  return <Text style={[type.label, { paddingLeft: 4 }]}>{children}</Text>;
}

/** Large tappable number field (litres, totals, prices). */
export function BigNumberField({ label, value, onChangeText, keyboardType = 'decimal-pad', highlight, size = 30, right }: {
  label: string; value: string; onChangeText: (t: string) => void; keyboardType?: 'decimal-pad' | 'number-pad';
  highlight?: boolean; size?: number; right?: ReactNode;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.big, (focused || highlight) && { borderColor: colors.accent, borderWidth: 2, padding: 11 }]}>
      <View style={{ flex: 1 }}>
        <Text style={type.label}>{label}</Text>
        <RNTextInput
          value={value}
          onChangeText={onChangeText}
          keyboardType={keyboardType}
          accessibilityLabel={label}
          placeholder="0"
          placeholderTextColor={colors.border}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[{ fontFamily: fonts.display, fontSize: size, color: colors.text, padding: 0, fontVariant: ['tabular-nums'] }, noWebOutline]}
        />
      </View>
      {right}
    </View>
  );
}

/** Odometer with "+N km since <date>" against the previous reading, so typos stand out. */
export function OdometerField({ value, onChange, vehicleId, date, excludeId }: {
  value: string; onChange: (v: string) => void; vehicleId: string; date: string; excludeId?: string;
}) {
  const [prev, setPrev] = useState<{ date: string; odometer: number } | null>(null);
  useEffect(() => {
    if (!vehicleId || !isValidISODate(date)) return;
    getOdometerNeighbors(vehicleId, date, excludeId).then(n => setPrev(n.before)).catch(() => setPrev(null));
  }, [vehicleId, date, excludeId]);

  const n = parseInt(value, 10);
  const delta = prev && n > 0 ? n - prev.odometer : null;
  const deltaColor = delta == null ? colors.muted : delta < 0 || delta > 10000 ? colors.danger : colors.ok;
  const since = prev ? new Date(`${prev.date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';

  return (
    <BigNumberField
      label="Odometer (km)"
      value={value ? formatNumber(n) : ''}
      onChangeText={t => onChange(sanitizeIntInput(t))}
      keyboardType="number-pad"
      size={24}
      right={prev ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: deltaColor, fontVariant: ['tabular-nums'] }}>
            {delta == null ? `last ${formatNumber(prev.odometer)}` : `${delta >= 0 ? '+' : ''}${formatNumber(delta)} km`}
          </Text>
          <Text style={type.small}>since {since}</Text>
        </View>
      ) : undefined}
    />
  );
}

const yesterdayISO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Date as YYYY-MM-DD with Today / Yesterday shortcuts. */
export function DateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const invalid = value.length >= 10 && !isValidISODate(value);
  const today = todayISO();
  const yesterday = yesterdayISO();
  return (
    <View style={{ gap: 8 }}>
      <FieldLabel>Date</FieldLabel>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Chip label="Today" selected={value === today} onPress={() => onChange(today)} />
        <Chip label="Yesterday" selected={value === yesterday} onPress={() => onChange(yesterday)} />
        <RNTextInput
          value={value}
          onChangeText={t => onChange(t.replace(/[^0-9-]/g, '').slice(0, 10))}
          keyboardType="numbers-and-punctuation"
          accessibilityLabel="Date, year-month-day"
          placeholder="YYYY-MM-DD"
          placeholderTextColor={colors.muted}
          style={[styles.dateInput, noWebOutline, invalid && { borderColor: colors.danger }]}
        />
      </View>
    </View>
  );
}

export const formStyles = StyleSheet.create({
  input: { backgroundColor: colors.surface },
  label: { fontFamily: fonts.semibold, fontSize: 12, color: colors.muted, paddingLeft: 4 },
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingTop: 8, paddingBottom: 4 },
  close: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, marginHorizontal: 20, marginBottom: 6, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tab: { flex: 1, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  body: { flexGrow: 1, padding: 20, paddingTop: 10, gap: 14 },
  footer: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 18, borderTopWidth: 1, borderTopColor: '#1E2228', backgroundColor: colors.bg },
  big: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  dateInput: { flex: 1, minWidth: 0, width: 0, height: 36, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, color: colors.text, fontFamily: fonts.semibold, fontSize: 13 },
});
