import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Menu } from 'react-native-paper';
import { router } from 'expo-router';
import { Plus, Archive, EllipsisVertical } from 'lucide-react-native';
import { setDefaultVehicle, archiveVehicle, Vehicle } from '../../db/queries';
import { useAllLogs, useArchivedVehicles, useVehicleList } from '../../hooks/useData';
import { showAlert } from '../../lib/dialogs';
import { computeVehicleStats } from '../../lib/stats';
import { colors, fonts, radius, type } from '../../theme';
import { GhostButton, PrimaryButton, Screen, ScreenHeader, SectionTitle } from '../../components/ui';
import { CompactVehicleCard, FeaturedVehicleCard, VehicleFigures } from '../../components/VehicleCard';
import { DataSettings } from '../../components/DataSettings';

function VehicleMenu({ v }: { v: Vehicle }) {
  const [open, setOpen] = useState(false);
  const close = (fn: () => void) => () => { setOpen(false); fn(); };
  return (
    <Menu
      visible={open}
      onDismiss={() => setOpen(false)}
      contentStyle={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md }}
      anchor={
        <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`${v.alias || v.model} options`}
          style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
          <EllipsisVertical size={20} color={colors.muted} />
        </Pressable>
      }
    >
      <Menu.Item title="Edit" onPress={close(() => router.push({ pathname: '/add-vehicle', params: { vehicleId: v.id } }))} />
      {!v.is_default && <Menu.Item title="Make default" onPress={close(() => setDefaultVehicle(v.id))} />}
      <Menu.Item
        title="Archive"
        titleStyle={{ color: colors.danger }}
        onPress={close(() => showAlert('Archive vehicle', `Archive ${v.make} ${v.model}? It is hidden from the garage, but its logs are kept.`, [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Archive', style: 'destructive', onPress: () => archiveVehicle(v.id) },
        ]))}
      />
    </Menu>
  );
}

export default function GarageScreen() {
  const { vehicles, loading } = useVehicleList();
  const archived = useArchivedVehicles();
  const logs = useAllLogs();

  const figures = useMemo(() => {
    const map = new Map<string, VehicleFigures>();
    for (const v of vehicles) {
      const vl = logs.filter(l => l.vehicle_id === v.id);
      const st = computeVehicleStats(vl);
      map.set(v.id, {
        odometer: st.currentOdometer,
        avgL100km: st.avgL100km,
        logCount: vl.length,
        lastLog: vl[0] ? new Date(`${vl[0].date.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : undefined,
      });
    }
    return map;
  }, [vehicles, logs]);

  const [featured, ...others] = vehicles; // default vehicle sorts first

  return (
    <Screen>
      <ScreenHeader
        title="Garage"
        right={<GhostButton label="Vehicle" icon={<Plus size={16} color={colors.text} />} onPress={() => router.push('/add-vehicle')} style={{ backgroundColor: colors.surface }} />}
      />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32, gap: 12 }}>
        {!loading && vehicles.length === 0 && (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 24 }}>
            <Text style={type.h2}>No vehicles yet</Text>
            <PrimaryButton label="Add your first vehicle" onPress={() => router.push('/add-vehicle')} />
          </View>
        )}
        {featured && <FeaturedVehicleCard vehicle={featured} figures={figures.get(featured.id)!} actions={<VehicleMenu v={featured} />} />}
        {others.map(v => <CompactVehicleCard key={v.id} vehicle={v} figures={figures.get(v.id)} actions={<VehicleMenu v={v} />} />)}

        {archived.length > 0 && (
          <Pressable onPress={() => router.push('/archived')} accessibilityRole="button"
            style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
            <Archive size={16} color={colors.muted} />
            <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.muted }}>
              Archived · {archived.map(a => a.alias || a.model).join(', ')}
            </Text>
          </Pressable>
        )}

        <SectionTitle>{"Data & app"}</SectionTitle>
        <DataSettings />
      </ScrollView>
    </Screen>
  );
}
