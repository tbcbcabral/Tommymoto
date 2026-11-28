import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { Image } from 'expo-image';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { Vehicle } from '../../db/queries';
import type { VehicleStats } from '../../lib/stats';
import { usePhotoUrl } from '../../lib/photos';
import { formatNumber } from '../../lib/utils';
import { StatRow, StatTile } from './StatTile';

const euros = (n: number) => formatNumber(Math.round(n));
const orNA = (n: number, digits = 2) => (n > 0 ? n.toFixed(digits) : 'N/A');

function VehicleAvatar({ vehicle }: { vehicle?: Vehicle }) {
  const theme = useTheme();
  const url = usePhotoUrl(vehicle?.profile_photo_uri);
  return (
    <View style={styles.avatarBox}>
      {url ? (
        <Image source={{ uri: url }} style={styles.avatar} contentFit="cover" />
      ) : (
        <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: theme.colors.surfaceVariant }]}>
          <MaterialCommunityIcons name="motorbike" size={32} color={theme.colors.onSurfaceVariant} />
        </View>
      )}
    </View>
  );
}

export function VehicleStatsSection({ stats, vehicle }: { stats: VehicleStats; vehicle?: Vehicle }) {
  return (
    <View>
      <StatRow>
        <StatTile label="Total Distance" value={formatNumber(stats.totalDistance)} unit="km">
          <VehicleAvatar vehicle={vehicle} />
        </StatTile>
      </StatRow>
      <StatRow>
        <StatTile label="Avg L/100km" value={orNA(stats.avgL100km)} />
        <StatTile label="Fuel Cost / km" value={orNA(stats.fuelCostPerKm)} unit={stats.fuelCostPerKm > 0 ? '€' : undefined} />
      </StatRow>
      <StatRow>
        <StatTile label="Fuel Spent" value={euros(stats.fuelSpent)} unit="€" />
        <StatTile label="Maint. Spent" value={euros(stats.maintenanceSpent)} unit="€" />
      </StatRow>
      <StatRow>
        <StatTile label="Accessories" value={euros(stats.accessoriesSpent)} unit="€" />
        <StatTile label="Other Expenses" value={euros(stats.expensesSpent)} unit="€" />
      </StatRow>
      <StatRow>
        <StatTile label="Total Spent" value={euros(stats.totalSpent)} unit="€" />
        <StatTile label="Running Cost / km" value={orNA(stats.runningCostPerKm)} unit={stats.runningCostPerKm > 0 ? '€' : undefined} />
      </StatRow>
      <Text variant="bodySmall" style={styles.footnote}>
        Last 30 days: €{euros(stats.spentLast30Days)} · Odometer: {formatNumber(stats.currentOdometer)} km
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatarBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: { justifyContent: 'center', alignItems: 'center' },
  footnote: { opacity: 0.6, textAlign: 'center', marginTop: 8 },
});
