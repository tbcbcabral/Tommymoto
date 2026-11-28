import { useQuery } from '@powersync/react';
import { useMemo } from 'react';
import { Vehicle, RefuelingEvent, MaintenanceEvent, Accessory, Reminder, Expense, LogEntry } from '../db/queries';
import { buildLogs, LOG_SOURCE_QUERIES, ServiceItemRow, VehicleNameRow } from '../lib/logs';

export function useVehicles() {
  const { data } = useQuery<Vehicle>('SELECT * FROM vehicles WHERE is_archived = 0 ORDER BY id DESC');
  return data.map(v => ({ ...v, is_default: v.is_default ? 1 : 0 }));
}

export function useArchivedVehicles() {
  const { data } = useQuery<Vehicle>('SELECT * FROM vehicles WHERE is_archived = 1 ORDER BY id DESC');
  return data.map(v => ({ ...v, is_default: v.is_default ? 1 : 0 }));
}

export function useReminders() {
  const { data } = useQuery<Reminder>('SELECT * FROM reminders ORDER BY created_at DESC');
  return data;
}

export function useExpenses(vehicleId?: string) {
  const query = vehicleId 
    ? 'SELECT * FROM expenses WHERE vehicle_id = ? ORDER BY date DESC'
    : 'SELECT * FROM expenses ORDER BY date DESC';
  const args = vehicleId ? [vehicleId] : [];
  const { data } = useQuery<Expense>(query, args);
  return data;
}

export function useAllLogs(): LogEntry[] {
  const { data: refuels } = useQuery<RefuelingEvent>(LOG_SOURCE_QUERIES.refuels);
  const { data: maintenance } = useQuery<MaintenanceEvent>(LOG_SOURCE_QUERIES.maintenance);
  const { data: accessories } = useQuery<Accessory>(LOG_SOURCE_QUERIES.accessories);
  const { data: serviceItems } = useQuery<ServiceItemRow>(LOG_SOURCE_QUERIES.serviceItems);
  const { data: vehicles } = useQuery<VehicleNameRow>(LOG_SOURCE_QUERIES.vehicles);

  return useMemo(
    () => buildLogs({ refuels, maintenance, accessories, serviceItems, vehicles }),
    [refuels, maintenance, accessories, serviceItems, vehicles]
  );
}
