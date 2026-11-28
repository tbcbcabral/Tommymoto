import { useState } from 'react';
import { FAB } from 'react-native-paper';
import { router } from 'expo-router';

const ACTIONS = [
  { icon: 'gas-station', label: 'Add Refuel', pathname: '/add-refuel' },
  { icon: 'wrench', label: 'Add Maintenance', pathname: '/add-maintenance' },
  { icon: 'shopping', label: 'Add Accessory', pathname: '/add-accessory' },
  { icon: 'cash', label: 'Add Expense', pathname: '/add-expense' },
] as const;

/** Speed-dial for adding any kind of log, preselecting the given vehicle. */
export function AddLogFab({ vehicleId }: { vehicleId?: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <FAB.Group
      open={open}
      visible
      icon={open ? 'close' : 'plus'}
      onStateChange={({ open }) => setOpen(open)}
      actions={ACTIONS.map(a => ({
        icon: a.icon,
        label: a.label,
        onPress: () => router.push({ pathname: a.pathname, params: vehicleId ? { vehicleId } : undefined }),
      }))}
    />
  );
}
