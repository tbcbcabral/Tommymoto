import type { RefuelingEvent, MaintenanceEvent, Accessory, Expense, LogEntry } from '../db/queries';

export type ServiceItemRow = { maintenance_event_id: string; price: number; service_type: string; note?: string };
export type VehicleNameRow = { id: string; alias: string; make: string; model: string };

export type LogSources = {
  refuels: RefuelingEvent[];
  maintenance: MaintenanceEvent[];
  accessories: Accessory[];
  expenses: Expense[];
  serviceItems: ServiceItemRow[];
  vehicles: VehicleNameRow[];
};

export const vehicleDisplayName = (v: { alias?: string | null; make?: string | null; model?: string | null }) =>
  v.alias || `${v.make ?? ''} ${v.model ?? ''}`.trim();

/**
 * Builds the unified, newest-first log list from raw table rows.
 * Pure function so the reactive hook (useAllLogs) and one-shot callers (getAllLogs) share one implementation.
 */
export function buildLogs({ refuels, maintenance, accessories, expenses, serviceItems, vehicles }: LogSources): LogEntry[] {
  const logs: LogEntry[] = [];

  const vehicleNames = new Map(vehicles.map(v => [v.id, vehicleDisplayName(v)]));
  const getVehicleName = (vid: string) => vehicleNames.get(vid) || 'Unknown Vehicle';

  const refuelsByVehicle: Record<string, RefuelingEvent[]> = {};
  refuels.forEach(r => {
    (refuelsByVehicle[r.vehicle_id] ??= []).push(r);
  });

  Object.values(refuelsByVehicle).forEach(vehicleRefuels => {
    vehicleRefuels.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime() || (a.odometer || 0) - (b.odometer || 0));

    let lastFullTankOdo: number | null = null;
    let litersSinceLastFullTank = 0;
    let costSinceLastFullTank = 0;

    vehicleRefuels.forEach(r => {
      let consumption: number | undefined;
      let cost_per_km: number | undefined;
      let interval_km: number | undefined;
      let interval_liters: number | undefined;
      let interval_cost: number | undefined;

      // Full-to-full method: everything put in since the last full tank was burnt over that distance.
      if (r.is_full_tank === 1 && lastFullTankOdo !== null && r.odometer && r.odometer > lastFullTankOdo) {
        interval_km = r.odometer - lastFullTankOdo;
        interval_liters = litersSinceLastFullTank + (r.liters || 0);
        interval_cost = costSinceLastFullTank + (r.total_price || 0);
        consumption = (interval_liters / interval_km) * 100;
        cost_per_km = interval_cost / interval_km;
      }

      if (r.is_full_tank === 1 && r.odometer) {
        lastFullTankOdo = r.odometer;
        litersSinceLastFullTank = 0;
        costSinceLastFullTank = 0;
      } else if (r.is_full_tank === 0 || r.is_full_tank === null) {
        litersSinceLastFullTank += r.liters || 0;
        costSinceLastFullTank += r.total_price || 0;
      }

      logs.push({
        id: `refuel-${r.id}`,
        type: 'refuel',
        vehicle_id: r.vehicle_id,
        vehicle_name: getVehicleName(r.vehicle_id),
        date: r.date,
        title: `Refuel: ${r.liters}L`,
        subtitle: `${r.fuel_type || 'Fuel'} ${r.petrol_station_brand ? `at ${r.petrol_station_brand}` : ''}`,
        price: r.total_price,
        odometer: r.odometer,
        liters: r.liters,
        is_full_tank: r.is_full_tank === 1,
        brand: r.petrol_station_brand,
        consumption,
        cost_per_km,
        interval_km,
        interval_liters,
        interval_cost,
        raw_event: r,
      });
    });
  });

  const itemsByEvent: Record<string, ServiceItemRow[]> = {};
  serviceItems.forEach(i => {
    (itemsByEvent[i.maintenance_event_id] ??= []).push(i);
  });

  maintenance.forEach(m => {
    const items = itemsByEvent[m.id] || [];
    logs.push({
      id: `maint-${m.id}`,
      type: 'maintenance',
      vehicle_id: m.vehicle_id,
      vehicle_name: getVehicleName(m.vehicle_id),
      date: m.date,
      title: 'Maintenance',
      subtitle: items.map(i => i.service_type).join(', ') || m.garage || 'Service',
      price: items.reduce((sum, item) => sum + item.price, 0),
      odometer: m.odometer,
      service_items: items,
      raw_event: { ...m, service_items: items },
    });
  });

  accessories.forEach(a => {
    logs.push({
      id: `acc-${a.id}`,
      type: 'accessory',
      vehicle_id: a.vehicle_id,
      vehicle_name: getVehicleName(a.vehicle_id),
      date: a.date,
      title: 'Accessory',
      subtitle: a.name,
      price: a.price,
      raw_event: a,
    });
  });

  expenses.forEach(e => {
    logs.push({
      id: `exp-${e.id}`,
      type: 'expense',
      vehicle_id: e.vehicle_id,
      vehicle_name: getVehicleName(e.vehicle_id),
      date: e.date,
      title: e.expense_type || 'Expense',
      subtitle: e.notes || '',
      price: e.price,
      raw_event: e,
    });
  });

  return logs.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

/** SQL shared by the reactive hook and the one-shot query so both see the same rows. */
export const LOG_SOURCE_QUERIES = {
  refuels: 'SELECT * FROM refueling_events',
  maintenance: 'SELECT * FROM maintenance_events',
  accessories: 'SELECT * FROM accessories',
  expenses: 'SELECT * FROM expenses',
  serviceItems: 'SELECT * FROM service_items',
  // All vehicles (archived too) so old logs still show a name.
  vehicles: 'SELECT id, make, model, alias FROM vehicles',
} as const;
