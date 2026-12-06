import { useMemo, useState } from 'react';
import { Animated, PanResponder, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Motorbike, Car, Settings, TriangleAlert, Plus } from 'lucide-react-native';
import { useVehicleList, useAllLogs, useReminders } from '@/hooks/useData';
import { useSelectedVehicle } from '@/hooks/useSelectedVehicle';
import { computeVehicleStats, evaluateReminder } from '../../lib/stats';
import { vehicleDisplayName } from '../../lib/logs';
import { usePhotoUrl } from '../../lib/photos';
import { formatNumber } from '../../lib/utils';
import { colors, fonts, radius, type } from '../../theme';
import { Card, CategoryIcon, IconButton, PrimaryButton, ProgressBar, Screen, ScreenHeader, SectionTitle, CATEGORY } from '../../components/ui';
import { SyncBadge } from '../../components/SyncBadge';
import { VehicleSwitcher } from '../../components/VehicleSwitcher';
import type { LogEntry, Vehicle } from '../../db/queries';

const YEAR_MS = 365 * 24 * 3600 * 1000;
const euros = (n: number) => `${formatNumber(Math.round(n))} €`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const SWIPE_DISTANCE = 60;
const SWIPE_VELOCITY = 0.5;

/** Horizontal swipe on the hero card: left = next vehicle, right = previous (wraps around). */
function useVehicleSwipe(vehicles: Vehicle[], currentId: string, onSelect: (id: string) => void) {
  const [offset] = useState(() => new Animated.Value(0));
  const responder = useMemo(() => {
    const step = (dir: 1 | -1) => {
      const i = vehicles.findIndex(v => v.id === currentId);
      return vehicles[(i + dir + vehicles.length) % vehicles.length];
    };
    const settle = () => Animated.spring(offset, { toValue: 0, useNativeDriver: false, bounciness: 6 }).start();
    return PanResponder.create({
      // Claim only clearly horizontal drags, so vertical scrolling and taps still work.
      onMoveShouldSetPanResponder: (_, g) => vehicles.length > 1 && Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
      onPanResponderTerminationRequest: () => false,
      onPanResponderMove: (_, g) => offset.setValue(g.dx * 0.5),
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > SWIPE_DISTANCE || Math.abs(g.vx) > SWIPE_VELOCITY) {
          const dir = g.dx < 0 ? 1 : -1;
          onSelect(step(dir).id);
          // The new vehicle slides in from the side the finger moved away from.
          offset.setValue(dir * 40);
        }
        settle();
      },
      onPanResponderTerminate: settle,
    });
  }, [vehicles, currentId, onSelect, offset]);
  const style = {
    transform: [{ translateX: offset }],
    opacity: offset.interpolate({ inputRange: [-150, 0, 150], outputRange: [0.5, 1, 0.5], extrapolate: 'clamp' }),
  };
  return { panHandlers: responder.panHandlers, style };
}

function VehicleDots({ vehicles, selectedId, onSelect }: { vehicles: Vehicle[]; selectedId: string; onSelect: (id: string) => void }) {
  if (vehicles.length < 2) return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 2 }}>
      {vehicles.map(v => {
        const on = v.id === selectedId;
        return (
          <Pressable key={v.id} onPress={() => onSelect(v.id)} hitSlop={6} accessibilityRole="button"
            accessibilityLabel={vehicleDisplayName(v)} accessibilityState={{ selected: on }} style={{ padding: 3 }}>
            <View style={{ width: on ? 18 : 6, height: 6, borderRadius: 3, backgroundColor: on ? colors.accent : colors.border }} />
          </Pressable>
        );
      })}
    </View>
  );
}

function VehicleHero({ vehicle, vehicles, odometer, lastRefuel, onSelect }: {
  vehicle: Vehicle; vehicles: Vehicle[]; odometer: number; lastRefuel?: LogEntry; onSelect: (id: string | null) => void;
}) {
  const photo = usePhotoUrl(vehicle.profile_photo_uri);
  const isCar = vehicle.default_fuel_type === 'Diesel';
  const swipe = useVehicleSwipe(vehicles, vehicle.id, onSelect);
  return (
    <View style={{ gap: 8 }}>
    <Animated.View {...swipe.panHandlers} style={swipe.style}>
    <Card style={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.xl, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={styles.avatar}>
          {photo ? <Image source={{ uri: photo }} style={StyleSheet.absoluteFill} contentFit="cover" />
            : isCar ? <Car size={28} color={colors.accent} /> : <Motorbike size={28} color={colors.accent} />}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={type.h2} numberOfLines={1}>{vehicleDisplayName(vehicle)}</Text>
          <Text style={type.small} numberOfLines={1}>{[`${vehicle.make} ${vehicle.model}`, vehicle.year].filter(Boolean).join(' · ')}</Text>
        </View>
        {vehicles.length > 1 && (
          <VehicleSwitcher vehicles={vehicles} selectedId={vehicle.id} onSelect={onSelect} label={`${vehicles.length} vehicles`} />
        )}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Text style={[type.label, { letterSpacing: 1 }]}>ODOMETER</Text>
          <Text style={[type.number, { fontSize: 38, color: colors.text, letterSpacing: -0.5 }]}>
            {odometer ? formatNumber(odometer) : '—'} <Text style={{ fontSize: 17, color: colors.muted }}>km</Text>
          </Text>
        </View>
        {lastRefuel && (
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={type.small}>Last refuel</Text>
            <Text style={type.strong}>{[shortDate(lastRefuel.date), lastRefuel.brand].filter(Boolean).join(' · ')}</Text>
          </View>
        )}
      </View>
    </Card>
    </Animated.View>
    <VehicleDots vehicles={vehicles} selectedId={vehicle.id} onSelect={onSelect} />
    </View>
  );
}

function Kpi({ label, value, unit, sub }: { label: string; value: string; unit: string; sub?: string }) {
  return (
    <Card style={{ flex: 1, gap: 2 }}>
      <Text style={type.label}>{label}</Text>
      <Text style={[type.number, { fontSize: 28, color: colors.text }]}>
        {value}<Text style={{ fontSize: 13, color: colors.muted }}> {unit}</Text>
      </Text>
      {!!sub && <Text style={type.small}>{sub}</Text>}
    </Card>
  );
}

export default function DashboardScreen() {
  const { vehicles, loading } = useVehicleList();
  const logs = useAllLogs();
  const allReminders = useReminders();
  const { vehicle, vehicleId, setVehicleId } = useSelectedVehicle(vehicles);

  const vehicleLogs = useMemo(() => logs.filter(l => l.vehicle_id === vehicleId), [logs, vehicleId]);
  const allTime = useMemo(() => computeVehicleStats(vehicleLogs), [vehicleLogs]);
  // Start of the rolling 12-month window, fixed when the screen mounts.
  const [cutoff] = useState(() => new Date(Date.now() - YEAR_MS).toISOString().slice(0, 10));
  const year = useMemo(() => computeVehicleStats(vehicleLogs.filter(l => l.date >= cutoff)), [vehicleLogs, cutoff]);

  const due = useMemo(() =>
    allReminders
      .filter(r => r.vehicle_id === vehicleId)
      .map(r => evaluateReminder(r, vehicleLogs, allTime.currentOdometer))
      .filter(r => !r.neverDone && r.status !== 'ok')
      .sort((a, b) => (a.status === b.status ? b.progress - a.progress : a.status === 'overdue' ? -1 : 1)),
  [allReminders, vehicleLogs, vehicleId, allTime.currentOdometer]);

  const lastRefuel = vehicleLogs.find(l => l.type === 'refuel');
  const lastFill = vehicleLogs.find(l => l.type === 'refuel' && l.consumption);
  const recent = vehicleLogs.slice(0, 3);
  const top = due[0];

  const split = [
    { key: 'refuel' as const, value: year.fuelSpent },
    { key: 'maintenance' as const, value: year.maintenanceSpent },
    { key: 'accessory' as const, value: year.accessoriesSpent },
    { key: 'expense' as const, value: year.expensesSpent },
  ];

  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });

  return (
    <Screen>
      <ScreenHeader
        eyebrow={today}
        title="Tommymoto"
        right={<>
          <SyncBadge />
          <IconButton label="Settings" icon={<Settings size={20} color={colors.text} />} onPress={() => router.push('/garage')} />
        </>}
      />

      <ScrollView contentContainerStyle={styles.scroll}>
        {!loading && !vehicle && (
          <Card style={{ alignItems: 'center', gap: 12, paddingVertical: 28 }}>
            <Motorbike size={44} color={colors.accent} />
            <Text style={type.h2}>No vehicles yet</Text>
            <Text style={[type.small, { textAlign: 'center' }]}>Add your first vehicle. If you already have data in the cloud, it appears here once it syncs.</Text>
            <PrimaryButton label="Add vehicle" icon={<Plus size={18} color={colors.onAccent} />} onPress={() => router.push('/add-vehicle')} />
          </Card>
        )}

        {vehicle && (
          <>
            <VehicleHero vehicle={vehicle} vehicles={vehicles} odometer={allTime.currentOdometer} lastRefuel={lastRefuel} onSelect={setVehicleId} />

            {top && (
              <Pressable onPress={() => router.push('/reminders')} accessibilityRole="button">
                <Card tone={top.status === 'overdue' ? 'danger' : 'default'} style={{ gap: 10 }}>
                  <View style={styles.between}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                      <TriangleAlert size={18} color={top.status === 'overdue' ? colors.accent : colors.warn} />
                      <Text style={type.strong} numberOfLines={1}>{top.service_type} {top.status === 'overdue' ? 'overdue' : 'due soon'}</Text>
                    </View>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.accentSoft }}>{top.headline}</Text>
                  </View>
                  <ProgressBar value={top.progress} color={top.status === 'overdue' ? colors.accent : colors.warn} track={top.status === 'overdue' ? '#4A2618' : colors.border} />
                  <View style={styles.between}>
                    <Text style={[type.small, { color: '#D9B3A0' }]}>{due.length > 1 ? `${due.length - 1} more service${due.length > 2 ? 's' : ''} due` : 'Tap to see reminders'}</Text>
                    <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: colors.accent }}>See all</Text>
                  </View>
                </Card>
              </Pressable>
            )}

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Kpi label="Consumption" value={year.avgL100km > 0 ? year.avgL100km.toFixed(2) : '—'} unit="L/100"
                sub={lastFill?.consumption ? `Last fill: ${lastFill.consumption.toFixed(2)}` : 'Needs two full tanks'} />
              <Kpi label="Running cost" value={year.runningCostPerKm > 0 ? year.runningCostPerKm.toFixed(2) : '—'} unit="€/km"
                sub={year.fuelCostPerKm > 0 ? `Fuel only: ${year.fuelCostPerKm.toFixed(2)} €/km` : undefined} />
            </View>

            <Card style={{ gap: 12 }}>
              <View style={styles.between}>
                <Text style={type.strong}>Last 12 months{year.totalDistance ? ` · ${formatNumber(year.totalDistance)} km` : ''}</Text>
                <Text style={[type.number, { fontSize: 22, color: colors.text }]}>{euros(year.totalSpent)}</Text>
              </View>
              <View style={{ flexDirection: 'row', height: 10, borderRadius: radius.pill, overflow: 'hidden', gap: 2, backgroundColor: colors.border }}>
                {year.totalSpent > 0 && split.filter(x => x.value > 0).map(x => (
                  <View key={x.key} style={{ flex: x.value, backgroundColor: CATEGORY[x.key].color }} />
                ))}
              </View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 6, columnGap: 12 }}>
                {split.map(x => (
                  <View key={x.key} style={{ width: '46%', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: CATEGORY[x.key].color }} />
                    <Text style={[type.body, { fontSize: 13, flex: 1 }]}>{CATEGORY[x.key].label}</Text>
                    <Text style={[type.strong, { fontSize: 13, fontVariant: ['tabular-nums'] }]}>{euros(x.value)}</Text>
                  </View>
                ))}
              </View>
            </Card>

            <SectionTitle right={<Pressable onPress={() => router.push('/logs')}><Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.accent }}>All logs</Text></Pressable>}>
              Recent
            </SectionTitle>
            {recent.length === 0 ? (
              <Text style={[type.small, { paddingHorizontal: 4 }]}>Nothing logged yet. Tap + to add a refuel.</Text>
            ) : (
              <View style={{ gap: 8 }}>
                {recent.map(l => (
                  <View key={l.id} style={styles.recent}>
                    <CategoryIcon type={l.type} size={36} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[type.strong, { fontSize: 14 }]} numberOfLines={1}>
                        {l.type === 'refuel' ? `Refuel · ${l.liters} L` : l.type === 'maintenance' ? l.subtitle : l.type === 'accessory' ? l.subtitle : l.title}
                      </Text>
                      <Text style={type.small} numberOfLines={1}>
                        {[shortDate(l.date), l.brand || l.raw_event?.garage, l.consumption ? `${l.consumption.toFixed(2)} L/100` : null].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                    <Text style={[type.strong, { fontVariant: ['tabular-nums'] }]}>{(l.price ?? 0).toFixed(2)} €</Text>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 14 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  avatar: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.border, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface },
});
