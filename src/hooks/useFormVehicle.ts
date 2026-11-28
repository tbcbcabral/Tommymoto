import { useState } from 'react';
import type { Vehicle } from '../db/queries';
import { useVehicleList } from './useData';

/**
 * Vehicle list plus the selected vehicle for a form.
 * New entries preselect the vehicle passed from the previous screen, else the default one.
 * Edit screens set the selection themselves once the record loads (pass `editing`).
 */
export function useFormVehicle(preferredId?: string, editing = false) {
  const { vehicles, loading } = useVehicleList();
  const [chosenId, setSelectedId] = useState('');

  // Until the user (or the loaded record) picks one, fall back to the preferred/default vehicle.
  const fallback = editing ? undefined : vehicles.find(v => v.id === preferredId) || vehicles.find(v => v.is_default) || vehicles[0];
  const selectedId = chosenId || fallback?.id || '';

  const selectedVehicle: Vehicle | undefined = vehicles.find(v => v.id === selectedId);
  return { vehicles, loading, selectedId, setSelectedId, selectedVehicle };
}
