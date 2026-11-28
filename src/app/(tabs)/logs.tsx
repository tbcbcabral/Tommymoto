import { useMemo, useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, TextInput, View, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Search, Pencil, Trash2 } from 'lucide-react-native';
import { deleteLog, LogEntry, LogType } from '../../db/queries';
import { useAllLogs, useVehicles } from '../../hooks/useData';
import { useVehicleSelection } from '../../lib/store';
import { showAlert } from '../../lib/dialogs';
import { usePhotoUrl } from '../../lib/photos';
import { computeVehicleStats } from '../../lib/stats';
import { formatNumber } from '../../lib/utils';
import { colors, fonts, radius, type } from '../../theme';
import { CategoryIcon, Chip, GhostButton, Screen, ScreenHeader, s as ui } from '../../components/ui';
import { VehicleSwitcher } from '../../components/VehicleSwitcher';
import { noWebOutline } from '../../components/form/FormScreen';

const EDIT_ROUTE = {
  refuel: '/add-refuel',
  maintenance: '/add-maintenance',
  accessory: '/add-accessory',
  expense: '/add-expense',
} as const satisfies Record<LogType, string>;

const FILTERS: { key: 'all' | LogType; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'refuel', label: 'Fuel' },
  { key: 'maintenance', label: 'Service' },
  { key: 'accessory', label: 'Gear' },
  { key: 'expense', label: 'Other' },
];

const monthKey = (iso: string) => iso.slice(0, 7);
const monthLabel = (key: string) => new Date(`${key}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const dayLabel = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const money = (n: number) => `${(n ?? 0).toFixed(2)} €`;

function titleOf(l: LogEntry) {
  if (l.type === 'refuel') return `${l.brand || 'Refuel'} · ${l.liters} L`;
  if (l.type === 'maintenance') return l.subtitle;
  if (l.type === 'accessory') return l.subtitle;
  return l.title;
}

function detailsOf(l: LogEntry, showVehicle: boolean) {
  const parts = [dayLabel(l.date)];
  if (showVehicle) parts.push(l.vehicle_name);
  if (l.type === 'maintenance' && l.raw_event?.garage) parts.push(l.raw_event.garage);
  if (l.type === 'accessory' && l.raw_event?.shop) parts.push(l.raw_event.shop);
  if (l.odometer) parts.push(`${formatNumber(l.odometer)} km`);
  if (l.type === 'refuel') parts.push(l.is_full_tank ? 'full' : 'partial');
  return parts.join(' · ');
}

function Receipt({ value }: { value: string }) {
  const url = usePhotoUrl(value);
  if (!url) return null;
  return <Image source={{ uri: url }} style={{ width: '100%', height: 220, borderRadius: 12, marginTop: 4 }} contentFit="contain" />;
}

export default function LogsScreen() {
  const logs = useAllLogs();
  const vehicles = useVehicles();
  const { vehicleId, setVehicleId } = useVehicleSelection();
  const [filter, setFilter] = useState<'all' | LogType>('all');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  // On this tab "no selection" means all vehicles.
  const vehicleFilter = vehicles.some(v => v.id === vehicleId) ? vehicleId : null;

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return logs.filter(l =>
      (filter === 'all' || l.type === filter) &&
      (!vehicleFilter || l.vehicle_id === vehicleFilter) &&
      (!q || [titleOf(l), l.subtitle, l.brand, l.raw_event?.garage, l.raw_event?.shop, l.raw_event?.notes,
        ...(l.service_items ?? []).flatMap(i => [i.service_type, i.note])]
        .some(t => t && String(t).toLowerCase().includes(q)))
    );
  }, [logs, filter, vehicleFilter, query]);

  // Average consumption per vehicle, to colour each fill above/below its normal.
  const avgByVehicle = useMemo(() => {
    const map = new Map<string, number>();
    for (const v of vehicles) map.set(v.id, computeVehicleStats(logs.filter(l => l.vehicle_id === v.id)).avgL100km);
    return map;
  }, [logs, vehicles]);

  const sections = useMemo(() => {
    const groups = new Map<string, LogEntry[]>();
    for (const l of visible) {
      const k = monthKey(l.date);
      groups.set(k, [...(groups.get(k) ?? []), l]);
    }
    return Array.from(groups, ([key, data]) => ({ key, title: monthLabel(key), total: data.reduce((t, l) => t + (l.price || 0), 0), data }));
  }, [visible]);

  const handleDelete = (id: string) =>
    showAlert('Delete log', 'Are you sure you want to delete this log?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => { setExpanded(null); deleteLog(id).catch(e => showAlert('Error', e.message)); } },
    ]);

  return (
    <Screen>
      <ScreenHeader
        title="Logs"
        right={<VehicleSwitcher vehicles={vehicles} selectedId={vehicleFilter} onSelect={setVehicleId} allOption />}
      />
      <View style={{ paddingHorizontal: 20, gap: 12, paddingBottom: 8 }}>
        <View style={styles.search}>
          <Search size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search station, garage, service…"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Search logs"
            style={[styles.searchInput, noWebOutline]}
          />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map(f => <Chip key={f.key} label={f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} />)}
        </ScrollView>
      </View>

      <SectionList
        sections={sections}
        keyExtractor={item => item.id}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        ListEmptyComponent={<Text style={[type.small, { textAlign: 'center', marginTop: 40 }]}>No logs match these filters.</Text>}
        renderSectionHeader={({ section }) => (
          <View style={styles.sectionHeader}>
            <Text style={type.section}>{section.title}</Text>
            <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>{money(section.total)}</Text>
          </View>
        )}
        renderItem={({ item: l, index, section }) => {
          const first = index === 0;
          const last = index === section.data.length - 1;
          const open = expanded === l.id;
          const avg = avgByVehicle.get(l.vehicle_id) ?? 0;
          const consColor = !l.consumption || !avg ? colors.muted : l.consumption > avg * 1.05 ? colors.accentSoft : l.consumption < avg * 0.95 ? colors.ok : colors.muted;
          return (
            <View style={[styles.rowWrap, first && styles.top, last && styles.bottom, !last && ui.rowDivider]}>
              <Pressable onPress={() => setExpanded(open ? null : l.id)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={ui.row}>
                <CategoryIcon type={l.type} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={type.strong} numberOfLines={open ? undefined : 1}>{titleOf(l)}</Text>
                  <Text style={type.small} numberOfLines={1}>{detailsOf(l, !vehicleFilter && vehicles.length > 1)}</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[type.strong, { fontVariant: ['tabular-nums'] }]}>{money(l.price)}</Text>
                  {!!l.consumption && <Text style={{ fontFamily: fonts.medium, fontSize: 12, color: consColor, fontVariant: ['tabular-nums'] }}>{l.consumption.toFixed(2)} L/100</Text>}
                </View>
              </Pressable>

              {open && (
                <View style={{ paddingHorizontal: 14, paddingBottom: 12, paddingLeft: 66, gap: 8 }}>
                  {(l.service_items ?? []).map((it, i) => (
                    <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                      <Text style={[type.body, { fontSize: 13, flex: 1 }]}>{it.service_type}{it.note ? ` · ${it.note}` : ''}</Text>
                      <Text style={[type.small, { fontVariant: ['tabular-nums'] }]}>{money(it.price)}</Text>
                    </View>
                  ))}
                  {l.type === 'expense' && !!l.raw_event?.notes && <Text style={[type.small, { color: colors.textSoft }]}>{l.raw_event.notes}</Text>}
                  {!!l.raw_event?.receipt_image_uri && <Receipt value={l.raw_event.receipt_image_uri} />}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                    <GhostButton label="Edit" icon={<Pencil size={14} color={colors.text} />} onPress={() => router.push({ pathname: EDIT_ROUTE[l.type], params: { logId: l.id } })} />
                    <GhostButton label="" accessibilityLabel="Delete log" icon={<Trash2 size={16} color={colors.danger} />}
                      style={{ borderColor: colors.dangerStrongBorder, width: 44 }} onPress={() => handleDelete(l.id)} />
                  </View>
                </View>
              )}
            </View>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 46, paddingHorizontal: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  searchInput: { flex: 1, color: colors.text, fontFamily: fonts.body, fontSize: 15, height: '100%' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4, paddingTop: 18, paddingBottom: 8 },
  rowWrap: { backgroundColor: colors.surface, borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.border },
  top: { borderTopWidth: 1, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  bottom: { borderBottomWidth: 1, borderBottomColor: colors.border, borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
});
