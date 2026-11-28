// Reactive queries: components re-render whenever the underlying tables change
// (local edits or rows synced down by PowerSync).
import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { Vehicle, RefuelingEvent, MaintenanceEvent, Accessory, Reminder, Expense, LogEntry, REMINDERS_QUERY } from '../db/queries';
import { buildLogs, LOG_SOURCE_QUERIES, ServiceItemRow, VehicleNameRow } from '../lib/logs';

// Default vehicle first, then by make/model so the order is stable.
const VEHICLE_ORDER = 'ORDER BY is_default DESC, make, model';

const ACTIVE_VEHICLES = `SELECT * FROM vehicles WHERE is_archived = 0 ${VEHICLE_ORDER}`;

export function useVehicles(): Vehicle[] {
  return useQuery<Vehicle>(ACTIVE_VEHICLES).data;
}

/** Same as useVehicles, plus whether the first query result is still pending. */
export function useVehicleList(): { vehicles: Vehicle[]; loading: boolean } {
  const { data, isLoading } = useQuery<Vehicle>(ACTIVE_VEHICLES);
  return { vehicles: data, loading: isLoading };
}

export function useArchivedVehicles(): Vehicle[] {
  return useQuery<Vehicle>(`SELECT * FROM vehicles WHERE is_archived = 1 ${VEHICLE_ORDER}`).data;
}

export function useReminders(): Reminder[] {
  return useQuery<Reminder>(REMINDERS_QUERY).data;
}

export type AccessoryWithVehicle = Accessory & { vehicle_name: string | null };

export function useAccessories(): AccessoryWithVehicle[] {
  return useQuery<AccessoryWithVehicle>(`
    SELECT a.*, COALESCE(NULLIF(v.alias, ''), v.make || ' ' || v.model) AS vehicle_name
    FROM accessories a LEFT JOIN vehicles v ON a.vehicle_id = v.id
    ORDER BY a.date DESC`).data;
}

export function useAllLogs(): LogEntry[] {
  const { data: refuels } = useQuery<RefuelingEvent>(LOG_SOURCE_QUERIES.refuels);
  const { data: maintenance } = useQuery<MaintenanceEvent>(LOG_SOURCE_QUERIES.maintenance);
  const { data: accessories } = useQuery<Accessory>(LOG_SOURCE_QUERIES.accessories);
  const { data: expenses } = useQuery<Expense>(LOG_SOURCE_QUERIES.expenses);
  const { data: serviceItems } = useQuery<ServiceItemRow>(LOG_SOURCE_QUERIES.serviceItems);
  const { data: vehicles } = useQuery<VehicleNameRow>(LOG_SOURCE_QUERIES.vehicles);

  return useMemo(
    () => buildLogs({ refuels, maintenance, accessories, expenses, serviceItems, vehicles }),
    [refuels, maintenance, accessories, expenses, serviceItems, vehicles]
  );
}
