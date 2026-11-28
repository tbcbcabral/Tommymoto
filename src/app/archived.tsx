import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { X } from 'lucide-react-native';
import { restoreVehicle, permanentlyDeleteVehicle, Vehicle } from '../db/queries';
import { useArchivedVehicles } from '../hooks/useData';
import { showAlert } from '../lib/dialogs';
import { colors, type } from '../theme';
import { GhostButton, Screen } from '../components/ui';
import { CompactVehicleCard } from '../components/VehicleCard';

export default function ArchivedScreen() {
  const vehicles = useArchivedVehicles();

  const handlePermanentDelete = (v: Vehicle) =>
    showAlert(
      'Delete permanently?',
      `Permanently delete ${v.make} ${v.model}? This cannot be undone: all its refuels, maintenance, accessories, expenses and reminders are deleted too.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete forever', style: 'destructive', onPress: () => permanentlyDeleteVehicle(v.id) },
      ]
    );

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 12 }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close"
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <X size={22} color={colors.text} />
        </Pressable>
        <Text style={[type.h2, { flex: 1 }]}>Archived vehicles</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, gap: 12 }}>
        <Text style={type.small}>Hidden from the garage; their logs are kept and still count in Logs.</Text>
        {vehicles.length === 0 && <Text style={[type.small, { textAlign: 'center', marginTop: 24 }]}>Nothing archived.</Text>}
        {vehicles.map(v => (
          <View key={v.id} style={{ gap: 8 }}>
            <CompactVehicleCard vehicle={v} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <GhostButton label="Restore to garage" onPress={() => restoreVehicle(v.id)} style={{ flex: 1 }} />
              <GhostButton label="Delete forever" onPress={() => handlePermanentDelete(v)} style={{ borderColor: colors.dangerStrongBorder }} textStyle={{ color: colors.danger }} />
            </View>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}
