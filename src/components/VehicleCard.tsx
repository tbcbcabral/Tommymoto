import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Motorbike, Car } from 'lucide-react-native';
import type { Vehicle } from '../db/queries';
import { usePhotoUrl } from '../lib/photos';
import { vehicleDisplayName } from '../lib/logs';
import { formatNumber } from '../lib/utils';
import { colors, fonts, radius, type } from '../theme';

const isCar = (v: Vehicle) => v.default_fuel_type === 'Diesel';
const specLine = (v: Vehicle) => [`${v.make} ${v.model}`, v.year, v.default_fuel_type].filter(Boolean).join(' · ');

export type VehicleFigures = { odometer: number; avgL100km: number; logCount: number; lastLog?: string };

function VehicleGlyph({ v, size }: { v: Vehicle; size: number }) {
  const Icon = isCar(v) ? Car : Motorbike;
  return <Icon size={size} color={isCar(v) ? colors.service : colors.accent} strokeWidth={1.6} />;
}

/** Large card with a photo banner, for the default vehicle. */
export function FeaturedVehicleCard({ vehicle: v, figures, actions }: { vehicle: Vehicle; figures: VehicleFigures; actions?: ReactNode }) {
  const url = usePhotoUrl(v.profile_photo_uri);
  return (
    <View style={styles.featured}>
      <View style={styles.banner}>
        {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <VehicleGlyph v={v} size={64} />}
        {!!v.is_default && <View style={styles.badge}><Text style={styles.badgeText}>DEFAULT</Text></View>}
      </View>
      <View style={{ padding: 14, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={{ flex: 1 }}>
            <Text style={type.h2}>{vehicleDisplayName(v)}</Text>
            <Text style={type.small}>{specLine(v)}</Text>
          </View>
          {actions}
        </View>
        <View style={{ flexDirection: 'row' }}>
          {[
            ['ODOMETER', figures.odometer ? formatNumber(figures.odometer) : '—'],
            ['AVG L/100', figures.avgL100km > 0 ? figures.avgL100km.toFixed(2) : '—'],
            ['LOGS', String(figures.logCount)],
          ].map(([k, val]) => (
            <View key={k} style={{ flex: 1 }}>
              <Text style={[type.label, { fontSize: 11 }]}>{k}</Text>
              <Text style={[type.strong, { fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }]}>{val}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

/** Compact row card for other vehicles (and the archive). */
export function CompactVehicleCard({ vehicle: v, figures, actions }: { vehicle: Vehicle; figures?: VehicleFigures; actions?: ReactNode }) {
  const url = usePhotoUrl(v.profile_photo_uri);
  return (
    <View style={styles.compact}>
      <View style={styles.thumb}>
        {url ? <Image source={{ uri: url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <VehicleGlyph v={v} size={28} />}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[type.strong, { fontFamily: fonts.bold, fontSize: 16 }]}>{vehicleDisplayName(v)}</Text>
        <Text style={type.small} numberOfLines={1}>{specLine(v)}</Text>
        {figures && (
          <Text style={[type.small, { color: colors.textSoft, marginTop: 2, fontVariant: ['tabular-nums'] }]}>
            {[figures.odometer ? `${formatNumber(figures.odometer)} km` : null, figures.lastLog ? `last log ${figures.lastLog}` : null].filter(Boolean).join(' · ') || 'No logs yet'}
          </Text>
        )}
      </View>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  featured: { borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' },
  banner: { height: 120, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  badge: { position: 'absolute', top: 10, left: 10, height: 24, paddingHorizontal: 9, borderRadius: radius.pill, backgroundColor: colors.accent, justifyContent: 'center' },
  badgeText: { fontFamily: fonts.bold, fontSize: 11, color: colors.onAccent },
  compact: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  thumb: { width: 56, height: 56, borderRadius: 16, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
