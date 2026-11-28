import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Card, Title, Button, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { restoreVehicle, permanentlyDeleteVehicle, Vehicle } from '../db/queries';
import { useArchivedVehicles } from '../hooks/useData';
import { showAlert } from '../lib/dialogs';
import { VehicleCardTitle } from '../components/VehicleCard';

export default function ArchivedScreen() {
  const theme = useTheme();
  const vehicles = useArchivedVehicles();

  const handlePermanentDelete = (v: Vehicle) =>
    showAlert(
      'PERMANENTLY DELETE?',
      `Permanently delete ${v.make} ${v.model}? This CANNOT be undone: all its refuels, maintenance, accessories, expenses and reminders are deleted too.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'DELETE FOREVER', style: 'destructive', onPress: () => permanentlyDeleteVehicle(v.id) },
      ]
    );

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Title style={styles.header}>Archived Vehicles</Title>
        <Text style={styles.warningText}>These vehicles are hidden from your main garage but their data is safely preserved.</Text>

        {vehicles.length === 0 ? (
          <Card style={styles.card}>
            <Card.Title title="No Archived Vehicles" subtitle="Your archive is empty." />
          </Card>
        ) : (
          vehicles.map(v => (
            <Card key={v.id} style={styles.card}>
              <VehicleCardTitle vehicle={v} />
              <Card.Actions>
                <Button mode="contained" onPress={() => restoreVehicle(v.id)}>Restore to Garage</Button>
                <Button mode="outlined" textColor={theme.colors.error} onPress={() => handlePermanentDelete(v)}>Delete Forever</Button>
              </Card.Actions>
            </Card>
          ))
        )}

        <Button mode="outlined" style={{ marginTop: 20 }} onPress={() => router.back()}>Close Archive</Button>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16 },
  header: { marginBottom: 4 },
  warningText: { marginBottom: 20, opacity: 0.6 },
  card: { marginBottom: 16, opacity: 0.8 },
});
