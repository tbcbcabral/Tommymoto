import type { Vehicle } from '../db/queries';
import { useVehicleSelection } from '../lib/store';

/** Selected active vehicle; falls back to the default (or first) one. */
export function useSelectedVehicle(vehicles: Vehicle[]) {
  const { vehicleId, setVehicleId } = useVehicleSelection();
  const vehicle = vehicles.find(v => v.id === vehicleId) ?? vehicles.find(v => v.is_default) ?? vehicles[0];
  return { vehicle, vehicleId: vehicle?.id ?? null, setVehicleId };
}
