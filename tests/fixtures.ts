import { buildLogs, LogSources } from '../src/lib/logs';

export const refuel = (id: string, date: string, odometer: number, liters: number, total_price: number, full = 1, vehicle_id = 'v1') => ({
  id, vehicle_id, date, odometer, liters, total_price, is_full_tank: full, fuel_type: 'Petrol', petrol_station_brand: 'Galp',
});

export const VEHICLES = [
  { id: 'v1', alias: 'XR', make: 'Honda', model: 'XR125' },
  { id: 'v2', alias: '', make: 'Skoda', model: 'Octavia/RS' },
];

export function makeLogs(partial: Partial<LogSources> = {}) {
  return buildLogs({
    vehicles: VEHICLES,
    refuels: [],
    maintenance: [],
    accessories: [],
    expenses: [],
    serviceItems: [],
    ...partial,
  } as LogSources);
}
