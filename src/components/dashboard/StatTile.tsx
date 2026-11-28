import { StyleSheet, View } from 'react-native';
import { Card, Text, useTheme } from 'react-native-paper';

type Props = { label: string; value: string; unit?: string; children?: React.ReactNode };

export function StatTile({ label, value, unit, children }: Props) {
  const theme = useTheme();
  const labelColor = theme.dark ? '#ffffff' : '#1a3251';
  return (
    <Card style={styles.card}>
      <Card.Content style={styles.content}>
        <View style={styles.main}>
          <Text variant="titleSmall" style={[styles.label, { color: labelColor }]}>{label}</Text>
          <View style={styles.valueRow}>
            <Text style={styles.value} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
            {!!unit && <Text style={[styles.unit, { color: labelColor }]}>{unit}</Text>}
          </View>
        </View>
        {children}
      </Card.Content>
    </Card>
  );
}

export function StatRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 8, marginTop: 12 },
  card: { flex: 1 },
  content: { flexDirection: 'row', alignItems: 'center' },
  main: { flex: 2, alignItems: 'center' },
  label: { fontWeight: 'bold', textTransform: 'uppercase', textAlign: 'center' },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 4 },
  value: { fontSize: 34, fontWeight: '300', color: '#f36750' },
  unit: { fontSize: 18, fontWeight: 'bold', marginLeft: 4, marginBottom: 6 },
});
