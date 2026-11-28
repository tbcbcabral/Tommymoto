import { useState, useMemo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Card, useTheme, SegmentedButtons, Chip, Button, Searchbar } from 'react-native-paper';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { deleteLog, LogEntry, LogType } from '../../db/queries';
import { showAlert } from '../../lib/dialogs';
import { usePhotoUrl } from '../../lib/photos';
import { AddLogFab } from '../../components/AddLogFab';
import { formatNumber } from '../../lib/utils';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useAllLogs } from '../../hooks/useData';

const EDIT_ROUTE = {
  refuel: '/add-refuel',
  maintenance: '/add-maintenance',
  accessory: '/add-accessory',
  expense: '/add-expense',
} as const satisfies Record<LogType, string>;

const TYPE_ICON: Record<LogType, string> = { refuel: 'gas-station', maintenance: 'wrench', accessory: 'shopping', expense: 'cash' };
const TYPE_COLOR: Record<LogType, string> = { refuel: '#f59e0b', maintenance: '#ef4444', accessory: '#3b82f6', expense: '#10b981' };

function ReceiptThumb({ value }: { value: string }) {
  const url = usePhotoUrl(value);
  if (!url) return null;
  return <Image source={{ uri: url }} style={{ width: '100%', height: 220, borderRadius: 8, marginTop: 12 }} contentFit="contain" />;
}

export default function LogsScreen() {
  const theme = useTheme();
  const [filterType, setFilterType] = useState('all');
  const [filterVehicle, setFilterVehicle] = useState('all');
  const [chosenBrand, setFilterBrand] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);

  const logs = useAllLogs();


  const handleDelete = (id: string) => {
    showAlert('Delete Log', 'Are you sure you want to delete this log?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await deleteLog(id);
          setExpandedLogId(null);
        } catch (e: any) {
          showAlert('Error', e.message || 'Failed to delete log.');
        }
      }}
    ]);
  };

  const handleEdit = (log: LogEntry) => {
    router.push({ pathname: EDIT_ROUTE[log.type], params: { logId: log.id } });
  };

  // Vehicles that have logs of the current type, for the filter chips (id -> name).
  const vehicleFilters = useMemo(() => {
    const relevant = filterType === 'all' ? logs : logs.filter(l => l.type === filterType);
    const byId = new Map<string, string>();
    relevant.forEach(l => byId.set(l.vehicle_id, l.vehicle_name));
    return [['all', 'All Vehicles'] as const, ...Array.from(byId.entries())];
  }, [logs, filterType]);

  const brands = useMemo(() => {
    let relevantLogs = logs;
    if (filterType !== 'all') {
      relevantLogs = relevantLogs.filter(l => l.type === filterType);
    }
    if (filterVehicle !== 'all') {
      relevantLogs = relevantLogs.filter(l => l.vehicle_id === filterVehicle);
    }
    const unique = Array.from(new Set(relevantLogs.map(l => l.brand).filter((b): b is string => !!b && b.trim() !== '')));
    return ['all', ...unique];
  }, [logs, filterType, filterVehicle]);

  // A brand filter that no longer applies (type/vehicle changed) falls back to 'all'.
  const filterBrand = brands.includes(chosenBrand) ? chosenBrand : 'all';

  const filteredLogs = logs.filter(log => {
    const matchType = filterType === 'all' || log.type === filterType;
    const matchVehicle = filterVehicle === 'all' || log.vehicle_id === filterVehicle;
    const matchBrand = filterBrand === 'all' || log.brand === filterBrand;
    
    let matchSearch = true;
    if (searchQuery.trim().length > 0) {
      const q = searchQuery.toLowerCase();
      const titleMatch = log.title?.toLowerCase().includes(q);
      const subMatch = log.subtitle?.toLowerCase().includes(q);
      const brandMatch = log.brand?.toLowerCase().includes(q);
      const typeMatch = log.type?.toLowerCase().includes(q);
      const itemsMatch = log.raw_event?.service_items?.some((i: any) => i.service_type?.toLowerCase().includes(q) || i.note?.toLowerCase().includes(q));
      
      matchSearch = !!(titleMatch || subMatch || brandMatch || typeMatch || itemsMatch);
    }

    return matchType && matchVehicle && matchBrand && matchSearch;
  });


  const getIcon = (type: LogType) => TYPE_ICON[type];
  const getIconColor = (type: LogType) => TYPE_COLOR[type];

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <View style={styles.filterContainer}>
        <Searchbar
          placeholder="Search logs..."
          onChangeText={setSearchQuery}
          value={searchQuery}
          style={styles.searchbar}
        />

        <SegmentedButtons
          value={filterType}
          onValueChange={setFilterType}
          buttons={[
            { value: 'all', label: 'All' },
            { value: 'refuel', label: 'Fuel' },
            { value: 'maintenance', label: 'Service' },
            { value: 'accessory', label: 'Items' },
            { value: 'expense', label: 'Other' },
          ]}
          style={styles.segmentedButtons}
        />

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
          {vehicleFilters.length > 2 && vehicleFilters.map(([id, name]) => (
            <Chip
              key={`veh-${id}`}
              selected={filterVehicle === id}
              onPress={() => setFilterVehicle(id)}
              style={[styles.chip, filterVehicle === id && { backgroundColor: theme.colors.primaryContainer, borderColor: theme.colors.primary, borderWidth: 1 }]}
              textStyle={filterVehicle === id ? { color: theme.colors.onPrimaryContainer, fontWeight: 'bold' } : undefined}
              compact
            >
              {name}
            </Chip>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
          {brands.length > 1 && brands.map(b => (
            <Chip 
              key={`brd-${b}`} 
              selected={filterBrand === b} 
              onPress={() => setFilterBrand(b)}
              style={[styles.chip, filterBrand === b && { backgroundColor: theme.colors.primaryContainer, borderColor: theme.colors.primary, borderWidth: 1 }]}
              textStyle={filterBrand === b ? { color: theme.colors.onPrimaryContainer, fontWeight: 'bold' } : undefined}
              compact
            >
              {b === 'all' ? 'All Brands' : b}
            </Chip>
          ))}
        </ScrollView>
      </View>
      
      <ScrollView contentContainerStyle={styles.scroll}>
        {filteredLogs.length === 0 ? (
          <Card style={styles.logCard}>
            <Card.Content>
              <Text style={{ textAlign: 'center', opacity: 0.5 }}>No logs found for these filters.</Text>
            </Card.Content>
          </Card>
        ) : (
          filteredLogs.map(log => (
            <Card key={log.id} style={styles.logCard} onPress={() => setExpandedLogId(expandedLogId === log.id ? null : log.id)}>
              <Card.Title
                title={log.title}
                subtitle={`${log.date} • ${log.vehicle_name}`}
                left={() => (
                  <View style={[styles.iconBox, { backgroundColor: getIconColor(log.type) + '20' }]}>
                    <MaterialCommunityIcons name={getIcon(log.type) as any} size={24} color={getIconColor(log.type)} />
                  </View>
                )}
                right={() => (
                  <Text style={[styles.priceText, { paddingRight: 16 }]}>
                    {log.price >= 0 ? `€${formatNumber(log.price)}` : ''}
                  </Text>
                )}
              />
              <Card.Content>
                <View style={styles.detailsRow}>
                  {!!log.brand && <Text variant="bodySmall" style={styles.detailText}>🏷️ {log.brand}</Text>}
                  {log.type === 'maintenance' && !!log.raw_event?.garage && <Text variant="bodySmall" style={styles.detailText}>🏢 {log.raw_event.garage}</Text>}
                  {log.odometer !== undefined && <Text variant="bodySmall" style={styles.detailText}>🛣️ {formatNumber(log.odometer)} km</Text>}
                  {log.liters !== undefined && <Text variant="bodySmall" style={styles.detailText}>⛽ {log.liters} L</Text>}
                  {log.consumption !== undefined && <Text variant="bodySmall" style={[styles.detailText, {color: theme.colors.primary, fontWeight: 'bold'}]}>📈 {log.consumption.toFixed(2)} L/100km</Text>}
                  {log.is_full_tank !== undefined && <Text variant="bodySmall" style={styles.detailText}>{log.is_full_tank ? '✅ Full Tank' : '❌ Part Tank'}</Text>}
                </View>

                {expandedLogId === log.id && (
                  <>
                    {log.raw_event?.service_items && log.raw_event.service_items.length > 0 && (
                      <View style={styles.expandedItemsContainer}>
                        <Text variant="titleSmall" style={{ marginTop: 12, marginBottom: 8, opacity: 0.8 }}>Service Items:</Text>
                        {log.raw_event.service_items.map((item: any, idx: number) => (
                          <View key={idx} style={styles.serviceItemRow}>
                            <View style={{ flex: 1 }}>
                              <Text variant="bodyMedium">• {item.service_type}</Text>
                              {!!item.note && <Text variant="bodySmall" style={{ opacity: 0.6, marginLeft: 12, marginTop: -2 }}>{item.note}</Text>}
                            </View>
                            <Text variant="bodyMedium" style={{ opacity: 0.7 }}>€{formatNumber(item.price || 0)}</Text>
                          </View>
                        ))}
                      </View>
                    )}
                    {!!log.raw_event?.receipt_image_uri && <ReceiptThumb value={log.raw_event.receipt_image_uri} />}
                    {log.type === 'expense' && !!log.raw_event?.notes && (
                      <Text variant="bodySmall" style={{ marginTop: 8, opacity: 0.7 }}>{log.raw_event.notes}</Text>
                    )}
                    <View style={styles.actionButtonsRow}>
                      <Button mode="outlined" icon="pencil" onPress={() => handleEdit(log)} style={{ flex: 1, marginRight: 8 }}>Edit</Button>
                      <Button mode="contained" icon="delete" buttonColor={theme.colors.error} onPress={() => handleDelete(log.id)} style={{ flex: 1 }}>Delete</Button>
                    </View>
                  </>
                )}
              </Card.Content>
            </Card>
          ))
        )}
      </ScrollView>

      <AddLogFab vehicleId={filterVehicle === 'all' ? null : filterVehicle} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterContainer: {
    padding: 16,
    paddingBottom: 0,
  },
  searchbar: {
    marginBottom: 12,
    elevation: 0,
  },
  segmentedButtons: {
    width: '100%',
    marginBottom: 12,
  },
  chipScroll: {
    flexGrow: 0,
    marginBottom: 8,
  },
  chip: {
    marginRight: 8,
  },
  scroll: {
    padding: 16,
  },
  logCard: {
    marginBottom: 12,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  priceText: {
    fontSize: 16,
    fontWeight: 'bold',
  },
  detailsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 8,
  },
  detailText: {
    opacity: 0.7,
  },
  expandedItemsContainer: {
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#ffffff30',
  },
  serviceItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
    paddingLeft: 8,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#ffffff30',
  }
});
