import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Chip, Paragraph, Title, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useVehicleList, useAllLogs, useReminders } from '@/hooks/useData';
import { computeVehicleStats, evaluateReminder } from '../../lib/stats';
import { vehicleDisplayName } from '../../lib/logs';
import { VehicleStatsSection } from '../../components/dashboard/VehicleStatsSection';
import { RemindersCard } from '../../components/dashboard/RemindersCard';
import { DataActions } from '../../components/dashboard/DataActions';
import { AddLogFab } from '../../components/AddLogFab';

function SectionHeader({ icon, title, style }: { icon: string; title: string; style?: object }) {
  const theme = useTheme();
  return (
    <View style={[styles.header, style]}>
      <MaterialCommunityIcons name={icon as any} size={28} color={theme.colors.onSurface} style={{ marginRight: 8 }} />
      <Title style={{ marginBottom: 0, flexShrink: 1 }}>{title}</Title>
    </View>
  );
}

export default function DashboardScreen() {
  const theme = useTheme();
  const { vehicles, loading } = useVehicleList();
  const logs = useAllLogs();
  const allReminders = useReminders();
  const [chosenId, setSelectedId] = useState<string | null>(null);

  // Default vehicle until one is chosen; also recovers if the chosen one gets archived.
  const selectedId = vehicles.some(v => v.id === chosenId)
    ? chosenId
    : (vehicles.find(v => v.is_default) || vehicles[0])?.id ?? null;

  const selectedVehicle = vehicles.find(v => v.id === selectedId);
  const vehicleLogs = useMemo(() => logs.filter(l => l.vehicle_id === selectedId), [logs, selectedId]);
  const stats = useMemo(() => computeVehicleStats(vehicleLogs), [vehicleLogs]);
  const reminders = useMemo(
    () => allReminders.filter(r => r.vehicle_id === selectedId).map(r => evaluateReminder(r, vehicleLogs, stats.currentOdometer)),
    [allReminders, vehicleLogs, selectedId, stats.currentOdometer]
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        {!loading && vehicles.length === 0 && (
          <Card style={styles.emptyCard}>
            <Card.Content style={styles.emptyContent}>
              <MaterialCommunityIcons name="motorbike" size={48} color={theme.colors.primary} />
              <Title style={{ textAlign: 'center', marginTop: 12 }}>No vehicles yet</Title>
              <Paragraph style={{ textAlign: 'center', marginBottom: 16 }}>
                Add your first vehicle, or if you already have data in the cloud, wait for it to sync (see the status below).
              </Paragraph>
              <Button mode="contained" icon="plus" onPress={() => router.push('/add-vehicle')}>Add Vehicle</Button>
            </Card.Content>
          </Card>
        )}

        {vehicles.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.selector}>
            {vehicles.map(v => (
              <Chip key={v.id} selected={selectedId === v.id} onPress={() => setSelectedId(v.id)} style={styles.chip}>
                {vehicleDisplayName(v)}
              </Chip>
            ))}
          </ScrollView>
        )}

        {selectedVehicle && (
          <>
            <SectionHeader icon="chart-bar" title={`Analytics: ${vehicleDisplayName(selectedVehicle)}`} />
            <VehicleStatsSection stats={stats} vehicle={selectedVehicle} />
            <SectionHeader icon="bell-outline" title="Reminders" style={{ marginTop: 24 }} />
            <RemindersCard reminders={reminders} />
          </>
        )}

        <DataActions />
      </ScrollView>

      <AddLogFab vehicleId={selectedId} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16 },
  header: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  selector: { flexGrow: 0, marginBottom: 16 },
  chip: { marginRight: 8 },
  emptyCard: { marginBottom: 8, elevation: 2 },
  emptyContent: { alignItems: 'center', paddingVertical: 20 },
});
