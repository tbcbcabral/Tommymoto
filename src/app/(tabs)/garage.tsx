import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Card, Title, Button, FAB, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { setDefaultVehicle, archiveVehicle, Vehicle } from '../../db/queries';
import { useVehicleList } from '../../hooks/useData';
import { showAlert } from '../../lib/dialogs';
import { VehicleCardTitle } from '../../components/VehicleCard';

export default function GarageScreen() {
  const theme = useTheme();
  const { vehicles, loading } = useVehicleList();

  const handleArchive = (v: Vehicle) =>
    showAlert('Archive Vehicle', `Archive ${v.make} ${v.model}? It will be hidden from the garage, but its logs are kept.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Archive', style: 'destructive', onPress: () => archiveVehicle(v.id) },
    ]);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Title style={styles.header}>My Vehicles</Title>

        {!loading && vehicles.length === 0 ? (
          <Card style={styles.card}>
            <Card.Title title="No Vehicles Yet" subtitle="Get started by adding your first vehicle" />
            <Card.Actions>
              <Button mode="contained" onPress={() => router.push('/add-vehicle')}>Add Vehicle</Button>
            </Card.Actions>
          </Card>
        ) : (
          vehicles.map(v => (
            <Card key={v.id} style={[styles.card, v.is_default ? { borderColor: theme.colors.primary, borderWidth: 2 } : null]}>
              <VehicleCardTitle vehicle={v} />
              <Card.Content>
                <Text variant="bodyMedium">Fuel: {v.default_fuel_type || 'Not set'}</Text>
              </Card.Content>
              <Card.Actions>
                {!v.is_default && <Button onPress={() => setDefaultVehicle(v.id)}>Set as Default</Button>}
                <Button mode="outlined" onPress={() => router.push({ pathname: '/add-vehicle', params: { vehicleId: v.id } })}>Edit</Button>
                <Button mode="outlined" textColor={theme.colors.error} onPress={() => handleArchive(v)}>Archive</Button>
              </Card.Actions>
            </Card>
          ))
        )}
        <Button mode="text" icon="archive" onPress={() => router.push('/archived')} style={{ marginTop: 20, marginBottom: 80 }}>
          View Archived Vehicles
        </Button>
      </ScrollView>

      <FAB icon="plus" style={styles.fab} onPress={() => router.push('/add-vehicle')} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16 },
  header: { marginBottom: 16 },
  card: { marginBottom: 16 },
  fab: { position: 'absolute', margin: 16, right: 0, bottom: 0 },
});
