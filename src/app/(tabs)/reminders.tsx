import { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Modal } from 'react-native';
import { Text, Card, Title, FAB, Button, useTheme, SegmentedButtons, TextInput, IconButton } from 'react-native-paper';
import { addReminder, deleteReminder, getUniqueValues, Reminder, updateReminder } from '../../db/queries';
import { formatNumber } from '../../lib/utils';
import { useVehicles, useReminders, useAllLogs } from '../../hooks/useData';
import { showAlert } from '../../lib/dialogs';
import { canonicalServiceName, mergeServiceNames } from '../../lib/services';
import { evaluateReminder } from '../../lib/stats';
import { sanitizeIntInput } from '../../lib/forms';
import { VehiclePicker, SuggestionChips } from '../../components/form/VehiclePicker';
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

export default function RemindersScreen() {
  const theme = useTheme();
  const vehicles = useVehicles();
  const reminders = useReminders();
  const logs = useAllLogs();
  const [serviceTypes, setServiceTypes] = useState<string[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const set = (patch: Partial<Draft>) => setDraft(d => (d ? { ...d, ...patch } : d));

  useEffect(() => {
    getUniqueValues('service_items', 'service_type').then(db => setServiceTypes(mergeServiceNames(db)));
  }, []);

  const evaluated = useMemo(() => {
    const byVehicle = new Map<string, typeof logs>();
    logs.forEach(l => byVehicle.set(l.vehicle_id, [...(byVehicle.get(l.vehicle_id) ?? []), l]));
    return reminders.map(r => {
      const vLogs = byVehicle.get(r.vehicle_id) ?? [];
      const odo = vLogs.reduce((m, l) => Math.max(m, l.odometer || 0), 0);
      return evaluateReminder(r, vLogs, odo);
    });
  }, [reminders, logs]);

  const openNew = () => {
    const def = vehicles.find(v => v.is_default) || vehicles[0];
    setDraft(emptyDraft(def?.id));
  };

  const handleSave = async () => {
    if (!draft) return;
    if (!draft.vehicleId || !draft.serviceType.trim()) {
      showAlert('Error', 'Please select a vehicle and service type.');
      return;
    }
    const k = draft.mode !== 'time' ? parseInt(draft.intervalKms, 10) : NaN;
    const m = draft.mode !== 'odo' ? parseInt(draft.intervalMonths, 10) : NaN;
    if (isNaN(k) && isNaN(m)) {
      showAlert('Error', 'Please enter an odometer interval and/or a months interval.');
      return;
    }

    const payload = {
      vehicle_id: draft.vehicleId,
      service_type: canonicalServiceName(draft.serviceType),
      interval_kms: isNaN(k) ? null : k,
      notify_before_kms: isNaN(k) ? null : parseInt(draft.notifyBeforeKms, 10) || 0,
      interval_months: isNaN(m) ? null : m,
      repeat_interval_days: parseInt(draft.repeatDays, 10) || null,
    };

    try {
      // Written locally; PowerSync uploads it. Works offline and notifications can be scheduled right away.
      const id = draft.id ?? (await addReminder(payload));
      if (draft.id) await updateReminder(draft.id, payload);
      import('../../lib/reminder-eval').then(mod => mod.initializeReminder(id));
      setDraft(null);
    } catch (e: any) {
      showAlert('Error saving', e.message);
    }
  };

  const handleDelete = (id: string) =>
    showAlert('Delete Reminder', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteReminder(id) },
    ]);

  const statusColor = (s: string) => (s === 'overdue' ? theme.colors.error : s === 'warning' ? '#f59e0b' : undefined);
  const suggestions = draft ? serviceTypes.filter(t => t.toLowerCase().includes(draft.serviceType.toLowerCase())).slice(0, 15) : [];

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <PushNotificationsCard />
        <Title style={styles.header}>Active Reminders</Title>

        {evaluated.length === 0 ? (
          <Text style={{ opacity: 0.5 }}>No reminders set yet. Tap + to create one.</Text>
        ) : (
          evaluated.map(r => (
            <Card key={r.id} style={styles.card} onPress={() => setDraft(draftFromReminder(r))}>
              <Card.Title
                title={r.service_type}
                titleStyle={{ color: statusColor(r.status) }}
                subtitle={r.vehicle_name}
                right={props => <IconButton {...props} icon="delete" onPress={() => handleDelete(r.id)} />}
              />
              <Card.Content>
                {r.interval_months != null && <Text variant="bodyMedium">Every {r.interval_months} months</Text>}
                {r.interval_kms != null && (
                  <Text variant="bodyMedium">Every {formatNumber(r.interval_kms)} km (alert {r.notify_before_kms ?? 0} km before)</Text>
                )}
                <Text variant="bodySmall" style={{ marginTop: 6, opacity: 0.8, color: statusColor(r.status) }}>{r.message}</Text>
              </Card.Content>
            </Card>
          ))
        )}
      </ScrollView>

      <Modal visible={!!draft} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setDraft(null)}>
        {draft && (
          <View style={[styles.modalContainer, { backgroundColor: theme.colors.background }]}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Title style={{ marginBottom: 16 }}>{draft.id ? 'Edit Reminder' : 'Create Reminder'}</Title>

              <VehiclePicker vehicles={vehicles} selectedId={draft.vehicleId} onSelect={v => set({ vehicleId: v.id })} label="Vehicle" />

              <TextInput label="Service Type (e.g. Oil change)" value={draft.serviceType} onChangeText={t => set({ serviceType: t })} style={{ marginBottom: 8 }} />
              <SuggestionChips values={suggestions} onPick={t => set({ serviceType: t })} selected={draft.serviceType} />

              <SegmentedButtons
                value={draft.mode}
                onValueChange={v => set({ mode: v as Mode })}
                buttons={[
                  { value: 'odo', label: 'By Odometer' },
                  { value: 'time', label: 'By Time' },
                  { value: 'both', label: 'Both' },
                ]}
                style={{ marginBottom: 16 }}
              />

              {draft.mode !== 'time' && (
                <>
                  <TextInput
                    label="Odometer Interval (e.g. 12000 km)"
                    value={draft.intervalKms ? formatNumber(parseInt(draft.intervalKms, 10)) : ''}
                    onChangeText={t => set({ intervalKms: sanitizeIntInput(t) })}
                    keyboardType="number-pad"
                    style={styles.input}
                  />
                  {!!draft.intervalKms && (
                    <TextInput label="Notify me X km before" value={draft.notifyBeforeKms} onChangeText={t => set({ notifyBeforeKms: sanitizeIntInput(t) })} keyboardType="number-pad" style={styles.input} />
                  )}
                </>
              )}

              {draft.mode !== 'odo' && (
                <TextInput label="Time Interval (months)" value={draft.intervalMonths} onChangeText={t => set({ intervalMonths: sanitizeIntInput(t) })} keyboardType="number-pad" style={styles.input} />
              )}

              <TextInput label="Repeat notification every N days" value={draft.repeatDays} onChangeText={t => set({ repeatDays: sanitizeIntInput(t) })} keyboardType="number-pad" placeholder="e.g. 7" style={styles.input} />

              <Button mode="contained" onPress={handleSave} style={{ marginBottom: 16 }}>Save Reminder</Button>
              <Button onPress={() => setDraft(null)}>Cancel</Button>
            </ScrollView>
          </View>
        )}
      </Modal>

      <FAB icon="plus" style={styles.fab} onPress={openNew} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 80 },
  header: { marginBottom: 16 },
  card: { marginBottom: 12 },
  input: { marginBottom: 16 },
  fab: { position: 'absolute', margin: 16, right: 0, bottom: 0 },
  modalContainer: { flex: 1, padding: 20, paddingTop: 40 },
});
