import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TextInput, SegmentedButtons } from 'react-native-paper';
import { router } from 'expo-router';
import { Plus, X, Trash2 } from 'lucide-react-native';
import { addReminder, deleteReminder, getUniqueValues, Reminder, updateReminder } from '../../db/queries';
import { formatNumber } from '../../lib/utils';
import { useVehicles, useReminders, useAllLogs } from '../../hooks/useData';
import { useSelectedVehicle } from '../../hooks/useSelectedVehicle';
import { showAlert } from '../../lib/dialogs';
import { canonicalServiceName, mergeServiceNames } from '../../lib/services';
import { computeVehicleStats, evaluateReminder, EvaluatedReminder } from '../../lib/stats';
import { sanitizeIntInput } from '../../lib/forms';
import { vehicleDisplayName } from '../../lib/logs';
import { colors, fonts, type } from '../../theme';
import { Card, GhostButton, IconButton, Pill, PrimaryButton, ProgressBar, Screen, ScreenHeader, SectionTitle, s as ui } from '../../components/ui';
import { VehiclePicker, SuggestionChips } from '../../components/form/VehiclePicker';
import { VehicleSwitcher } from '../../components/VehicleSwitcher';
import { PushNotificationsCard } from '../../components/PushNotificationsCard';

type Mode = 'odo' | 'time' | 'both';
type Draft = {
  id: string | null;
  vehicleId: string;
  serviceType: string;
  mode: Mode;
  intervalKms: string;
  notifyBeforeKms: string;
  intervalMonths: string;
  repeatDays: string;
};

const emptyDraft = (vehicleId = ''): Draft => ({
  id: null, vehicleId, serviceType: '', mode: 'odo', intervalKms: '', notifyBeforeKms: '500', intervalMonths: '', repeatDays: '7',
});

const draftFromReminder = (r: Reminder): Draft => ({
  id: r.id,
  vehicleId: r.vehicle_id,
  serviceType: r.service_type,
  mode: r.interval_kms != null && r.interval_months != null ? 'both' : r.interval_months != null ? 'time' : 'odo',
  intervalKms: r.interval_kms ? String(r.interval_kms) : '',
  notifyBeforeKms: r.notify_before_kms != null ? String(r.notify_before_kms) : '500',
  intervalMonths: r.interval_months ? String(r.interval_months) : '',
  repeatDays: r.repeat_interval_days != null ? String(r.repeat_interval_days) : '7',
});

const intervalText = (r: Reminder) =>
  [r.interval_kms ? `${formatNumber(r.interval_kms)} km` : null, r.interval_months ? `${r.interval_months} months` : null]
    .filter(Boolean).join(' or ');

const lastText = (r: EvaluatedReminder) =>
  r.lastDate
    ? `Last: ${r.lastDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}${r.lastOdometer ? ` · ${formatNumber(r.lastOdometer)} km` : ''}`
    : '';

/** Opens a pre-filled maintenance entry; saving it resets the reminder. */
const markDone = (r: Reminder) =>
  router.push({ pathname: '/add-maintenance', params: { vehicleId: r.vehicle_id, service: r.service_type } });

function ReminderCard({ r, onEdit }: { r: EvaluatedReminder; onEdit: () => void }) {
  const overdue = r.status === 'overdue';
  const color = overdue ? colors.accent : r.status === 'warning' ? colors.warn : colors.ok;
  return (
    <Pressable onPress={onEdit} accessibilityRole="button" accessibilityHint="Edit reminder">
      <Card tone={overdue ? 'danger' : 'default'} style={{ gap: 10 }}>
        <View style={styles.between}>
          <View style={{ flex: 1 }}>
            <Text style={[type.strong, { fontSize: 16, fontFamily: fonts.bold }]}>{r.service_type}</Text>
            <Text style={type.small}>Every {intervalText(r)}</Text>
          </View>
          <Pill label={r.headline} color={overdue ? colors.accentSoft : r.status === 'warning' ? colors.warn : colors.ok}
            bg={overdue ? '#3A2016' : r.status === 'warning' ? colors.warnBg : colors.okBg} />
        </View>
        <ProgressBar value={r.progress} color={color} />
        <View style={styles.between}>
          <Text style={[type.small, { flex: 1 }]} numberOfLines={1}>{lastText(r)}</Text>
          <Pressable onPress={() => markDone(r)} accessibilityRole="button" style={styles.doneBtn}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 13, color: colors.bg }}>Mark done</Text>
          </Pressable>
        </View>
      </Card>
    </Pressable>
  );
}

export default function RemindersScreen() {
  const vehicles = useVehicles();
  const reminders = useReminders();
  const logs = useAllLogs();
  const { vehicle, vehicleId, setVehicleId } = useSelectedVehicle(vehicles);
  const [serviceTypes, setServiceTypes] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const set = (patch: Partial<Draft>) => setDraft(d => (d ? { ...d, ...patch } : d));

  useEffect(() => {
    getUniqueValues('service_items', 'service_type').then(db => setServiceTypes(mergeServiceNames(db)));
  }, []);

  const vehicleLogs = useMemo(() => logs.filter(l => l.vehicle_id === vehicleId), [logs, vehicleId]);
  const odometer = useMemo(() => computeVehicleStats(vehicleLogs).currentOdometer, [vehicleLogs]);
  const groups = useMemo(() => {
    const ev = reminders.filter(r => r.vehicle_id === vehicleId).map(r => evaluateReminder(r, vehicleLogs, odometer));
    const byProgress = (a: EvaluatedReminder, b: EvaluatedReminder) => b.progress - a.progress;
    return {
      overdue: ev.filter(r => !r.neverDone && r.status === 'overdue').sort(byProgress),
      soon: ev.filter(r => !r.neverDone && r.status === 'warning').sort(byProgress),
      ok: ev.filter(r => !r.neverDone && r.status === 'ok').sort(byProgress),
      never: ev.filter(r => r.neverDone),
    };
  }, [reminders, vehicleLogs, vehicleId, odometer]);
  const empty = !groups.overdue.length && !groups.soon.length && !groups.ok.length && !groups.never.length;

  const handleSave = async () => {
    if (!draft) return;
    if (!draft.vehicleId || !draft.serviceType.trim()) return showAlert('Error', 'Please select a vehicle and service type.');
    const k = draft.mode !== 'time' ? parseInt(draft.intervalKms, 10) : NaN;
    const m = draft.mode !== 'odo' ? parseInt(draft.intervalMonths, 10) : NaN;
    if (isNaN(k) && isNaN(m)) return showAlert('Error', 'Please enter an odometer interval and/or a months interval.');

    const payload = {
      vehicle_id: draft.vehicleId,
      service_type: canonicalServiceName(draft.serviceType),
      interval_kms: isNaN(k) ? null : k,
      notify_before_kms: isNaN(k) ? null : parseInt(draft.notifyBeforeKms, 10) || 0,
      interval_months: isNaN(m) ? null : m,
      repeat_interval_days: parseInt(draft.repeatDays, 10) || null,
    };
    try {
      const id = draft.id ?? (await addReminder(payload));
      if (draft.id) await updateReminder(draft.id, payload);
      import('../../lib/reminder-eval').then(mod => mod.initializeReminder(id));
      setDraft(null);
    } catch (e: any) {
      showAlert('Error saving', e.message);
    }
  };

  const handleDelete = (id: string) =>
    showAlert('Delete reminder', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { setDraft(null); deleteReminder(id); } },
    ]);

  const suggestions = draft ? serviceTypes.filter(t => t.toLowerCase().includes(draft.serviceType.toLowerCase())).slice(0, 15) : [];
  const edit = (r: Reminder) => setDraft(draftFromReminder(r));

  return (
    <Screen>
      <ScreenHeader
        title="Reminders"
        subtitle={vehicle ? `${vehicleDisplayName(vehicle)}${odometer ? ` · ${formatNumber(odometer)} km` : ''}` : undefined}
        right={<>
          {vehicles.length > 1 && <VehicleSwitcher vehicles={vehicles} selectedId={vehicleId} onSelect={setVehicleId} />}
          <IconButton label="New reminder" icon={<Plus size={20} color={colors.text} />} onPress={() => setDraft(emptyDraft(vehicleId ?? undefined))} />
        </>}
      />

      <ScrollView contentContainerStyle={styles.scroll}>
        <PushNotificationsCard />

        {empty && <Text style={[type.small, { textAlign: 'center', marginTop: 24 }]}>No reminders for this vehicle yet. Tap + to create one.</Text>}

        {groups.overdue.length > 0 && <SectionTitle color={colors.accentSoft}>Overdue · {groups.overdue.length}</SectionTitle>}
        {groups.overdue.map(r => <ReminderCard key={r.id} r={r} onEdit={() => edit(r)} />)}

        {groups.soon.length > 0 && <SectionTitle color={colors.warn}>Due soon · {groups.soon.length}</SectionTitle>}
        {groups.soon.map(r => <ReminderCard key={r.id} r={r} onEdit={() => edit(r)} />)}

        {groups.ok.length > 0 && <SectionTitle>On track · {groups.ok.length}</SectionTitle>}
        {groups.ok.map(r => <ReminderCard key={r.id} r={r} onEdit={() => edit(r)} />)}

        {groups.never.length > 0 && <SectionTitle>No record yet · {groups.never.length}</SectionTitle>}
        {groups.never.length > 0 && (
          <View style={ui.listCard}>
            {groups.never.map((r, i) => (
              <Pressable key={r.id} onPress={() => edit(r)} style={[ui.row, i < groups.never.length - 1 && ui.rowDivider]}>
                <View style={{ flex: 1 }}>
                  <Text style={type.strong}>{r.service_type}</Text>
                  <Text style={type.small}>Every {intervalText(r)}</Text>
                </View>
                <GhostButton label="Set last done" onPress={() => markDone(r)} style={{ minHeight: 34 }} />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={!!draft} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDraft(null)}>
        {draft && (
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <View style={styles.modalHeader}>
              <Pressable onPress={() => setDraft(null)} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
                <X size={22} color={colors.text} />
              </Pressable>
              <Text style={[type.h2, { flex: 1 }]}>{draft.id ? 'Edit reminder' : 'New reminder'}</Text>
              {draft.id && (
                <Pressable onPress={() => handleDelete(draft.id!)} accessibilityRole="button" accessibilityLabel="Delete reminder" style={styles.close}>
                  <Trash2 size={20} color={colors.danger} />
                </Pressable>
              )}
            </View>
            <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }} keyboardShouldPersistTaps="handled">
              <VehiclePicker vehicles={vehicles} selectedId={draft.vehicleId} onSelect={v => set({ vehicleId: v.id })} label="Vehicle" />
              <TextInput mode="outlined" label="Service (e.g. Oil change)" value={draft.serviceType} onChangeText={t => set({ serviceType: t })} />
              <SuggestionChips values={suggestions} onPick={t => set({ serviceType: t })} selected={draft.serviceType} />
              <SegmentedButtons
                value={draft.mode}
                onValueChange={v => set({ mode: v as Mode })}
                buttons={[{ value: 'odo', label: 'By km' }, { value: 'time', label: 'By time' }, { value: 'both', label: 'Both' }]}
              />
              {draft.mode !== 'time' && (
                <>
                  <TextInput mode="outlined" label="Every (km)" keyboardType="number-pad"
                    value={draft.intervalKms ? formatNumber(parseInt(draft.intervalKms, 10)) : ''} onChangeText={t => set({ intervalKms: sanitizeIntInput(t) })} />
                  <TextInput mode="outlined" label="Warn me this many km before" keyboardType="number-pad"
                    value={draft.notifyBeforeKms} onChangeText={t => set({ notifyBeforeKms: sanitizeIntInput(t) })} />
                </>
              )}
              {draft.mode !== 'odo' && (
                <TextInput mode="outlined" label="Every (months)" keyboardType="number-pad"
                  value={draft.intervalMonths} onChangeText={t => set({ intervalMonths: sanitizeIntInput(t) })} />
              )}
              <TextInput mode="outlined" label="Repeat the notification every (days)" keyboardType="number-pad"
                value={draft.repeatDays} onChangeText={t => set({ repeatDays: sanitizeIntInput(t) })} />
              <PrimaryButton label="Save reminder" onPress={handleSave} style={{ marginTop: 8 }} />
            </ScrollView>
          </View>
        )}
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 10 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  doneBtn: { height: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.text, justifyContent: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 16, paddingBottom: 4 },
  close: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
});
