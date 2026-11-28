import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Card, Title, FAB, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { formatNumber } from '../../lib/utils';
import { useAccessories } from '../../hooks/useData';

export default function AccessoriesScreen() {
  const theme = useTheme();
  const accessories = useAccessories();
  const total = accessories.reduce((sum, a) => sum + (a.price || 0), 0);

  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Title style={styles.header}>Accessories</Title>
        {accessories.length > 0 && (
          <Text variant="bodyMedium" style={{ opacity: 0.7, marginBottom: 12 }}>
            {accessories.length} items · €{formatNumber(total)} total
          </Text>
        )}

        {accessories.length === 0 ? (
          <Card style={styles.card}>
            <Card.Content>
              <Text style={{ textAlign: 'center', opacity: 0.6 }}>No accessories added yet.</Text>
            </Card.Content>
          </Card>
        ) : (
          accessories.map(item => (
            <Card
              key={item.id}
              style={styles.card}
              onPress={() => router.push({ pathname: '/add-accessory', params: { logId: `acc-${item.id}` } })}
            >
              <Card.Title
                title={item.name}
                subtitle={[item.vehicle_name, item.shop && `Purchased at ${item.shop}`].filter(Boolean).join(' • ')}
                right={() => <Text style={[styles.price, { color: theme.colors.primary }]}>€{formatNumber(item.price)}</Text>}
              />
              <Card.Content>
                <Text variant="bodySmall" style={{ opacity: 0.5 }}>Date: {item.date}</Text>
              </Card.Content>
            </Card>
          ))
        )}
      </ScrollView>

      <FAB icon="plus" style={styles.fab} onPress={() => router.push('/add-accessory')} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 16, paddingBottom: 96 },
  header: { marginBottom: 8 },
  card: { marginBottom: 16 },
  price: { fontSize: 16, fontWeight: 'bold', paddingRight: 16 },
  fab: { position: 'absolute', margin: 16, right: 0, bottom: 0 },
});
