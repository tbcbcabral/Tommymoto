import { useState } from 'react';
import { Pressable, Text } from 'react-native';
import { Menu } from 'react-native-paper';
import { ChevronDown, Check } from 'lucide-react-native';
import type { Vehicle } from '../db/queries';
import { vehicleDisplayName } from '../lib/logs';
import { colors, fonts, radius } from '../theme';

/** Compact button that opens a menu of vehicles. */
export function VehicleSwitcher({ vehicles, selectedId, onSelect, label, allOption }: {
  vehicles: Vehicle[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Button text; defaults to the selected vehicle's name. */
  label?: string;
  /** Adds an "All vehicles" entry that selects null. */
  allOption?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const selected = vehicles.find(v => v.id === selectedId);
  const text = label ?? (selected ? vehicleDisplayName(selected) : 'All vehicles');
  const pick = (id: string | null) => { setOpen(false); onSelect(id); };

  return (
    <Menu
      visible={open}
      onDismiss={() => setOpen(false)}
      anchorPosition="bottom"
      contentStyle={{ backgroundColor: colors.surfaceRaised, borderRadius: radius.md }}
      anchor={
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Choose vehicle"
          onPress={() => setOpen(true)}
          style={{ height: 38, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 6 }}
        >
          <Text style={{ fontFamily: fonts.semibold, fontSize: 13, color: colors.text }} numberOfLines={1}>{text}</Text>
          <ChevronDown size={14} color={colors.text} />
        </Pressable>
      }
    >
      {allOption && (
        <Menu.Item title="All vehicles" onPress={() => pick(null)} leadingIcon={selectedId === null ? () => <Check size={18} color={colors.accent} /> : undefined} />
      )}
      {vehicles.map(v => (
        <Menu.Item
          key={v.id}
          title={vehicleDisplayName(v)}
          onPress={() => pick(v.id)}
          leadingIcon={v.id === selectedId ? () => <Check size={18} color={colors.accent} /> : undefined}
        />
      ))}
    </Menu>
  );
}
