import { ScrollView, StyleSheet } from 'react-native';
import { Chip, Text } from 'react-native-paper';
import type { Vehicle } from '../../db/queries';
import { vehicleDisplayName } from '../../lib/logs';

type Props = {
  vehicles: Vehicle[];
  selectedId: string;
  onSelect: (vehicle: Vehicle) => void;
  label?: string;
};

export function VehiclePicker({ vehicles, selectedId, onSelect, label = 'Select Vehicle' }: Props) {
  return (
    <>
      {!!label && <Text style={styles.label}>{label}</Text>}
      <ChipRow>
        {vehicles.map(v => (
          <Chip key={v.id} selected={selectedId === v.id} onPress={() => onSelect(v)} style={styles.chip}>
            {vehicleDisplayName(v)}
          </Chip>
        ))}
      </ChipRow>
    </>
  );
}

export function ChipRow({ children }: { children: React.ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

/** Tap-to-fill chips for values used before (garages, shops, brands...). */
export function SuggestionChips({ values, onPick, selected }: { values: string[]; onPick: (v: string) => void; selected?: string }) {
  if (values.length === 0) return null;
  return (
    <ChipRow>
      {values.map(v => (
        <Chip key={v} onPress={() => onPick(v)} selected={selected === v} style={styles.chip} compact>
          {v}
        </Chip>
      ))}
    </ChipRow>
  );
}

const styles = StyleSheet.create({
  label: { marginBottom: 8, opacity: 0.7 },
  scroll: { flexGrow: 0, marginBottom: 12 },
  content: { alignItems: 'center', paddingVertical: 4 },
  chip: { marginRight: 8, alignSelf: 'flex-start' },
});
