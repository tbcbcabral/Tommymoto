// Builds the Excel workbook: a "Summary" sheet plus one sheet per vehicle, every log as a
// row with its fields in columns. (A plain CSV holds one table only, so it can't have sheets.)
// No React Native imports here, so it can be unit-tested in Node.
import type { LogEntry, Vehicle } from '../db/queries';
import { computeVehicleStats } from './stats';
import { vehicleDisplayName } from './logs';

const TYPE_LABEL: Record<LogEntry['type'], string> = {
  refuel: 'Refuel',
  maintenance: 'Maintenance',
  accessory: 'Accessory',
  expense: 'Expense',
};

const round = (n: number | undefined, digits = 2) => (n == null || !isFinite(n) ? '' : Number(n.toFixed(digits)));

/** One spreadsheet row per log; maintenance items are listed in the Description column. */
function logToRow(l: LogEntry) {
  const e = l.raw_event ?? {};
  const description =
    l.type === 'maintenance'
      ? (l.service_items ?? []).map(i => `${i.service_type} (€${i.price})${i.note ? ` - ${i.note}` : ''}`).join('; ')
      : l.type === 'refuel'
        ? `${l.liters} L ${e.fuel_type ?? ''}`.trim()
        : l.type === 'accessory'
          ? e.name
          : e.expense_type;
  return {
    Date: l.date,
    Type: TYPE_LABEL[l.type],
    'Odometer (km)': l.odometer ?? '',
    Description: description ?? '',
    'Price (€)': round(l.price),
    'Liters': l.type === 'refuel' ? round(l.liters) : '',
    'Fuel type': l.type === 'refuel' ? e.fuel_type ?? '' : '',
    'Station': l.type === 'refuel' ? e.petrol_station_brand ?? '' : '',
    'Full tank': l.type === 'refuel' ? (l.is_full_tank ? 'Yes' : 'No') : '',
    'L/100km': round(l.consumption),
    '€/km (fuel)': round(l.cost_per_km, 3),
    'Garage / Shop': e.garage ?? e.shop ?? '',
    Notes: e.notes ?? '',
  };
}

/** Excel sheet names: max 31 chars, no []:*?/\ and unique. */
function sheetName(base: string, used: Set<string>) {
  const clean = base.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Vehicle';
  let name = clean;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${clean.slice(0, 27)} (${i})`;
  used.add(name.toLowerCase());
  return name;
}

/** Builds the workbook and returns its bytes. */
export async function buildWorkbook(vehicles: Vehicle[], logs: LogEntry[]): Promise<Uint8Array> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const used = new Set<string>(['summary']);

  const summary = vehicles.map(v => {
    const s = computeVehicleStats(logs.filter(l => l.vehicle_id === v.id));
    return {
      Vehicle: vehicleDisplayName(v),
      'Make / Model': `${v.make} ${v.model}`,
      Year: v.year ?? '',
      Plate: v.license_plate ?? '',
      Archived: v.is_archived ? 'Yes' : 'No',
      'Odometer (km)': s.currentOdometer,
      'Distance logged (km)': s.totalDistance,
      'Avg L/100km': round(s.avgL100km),
      'Fuel €/km': round(s.fuelCostPerKm, 3),
      'Fuel (€)': round(s.fuelSpent),
      'Maintenance (€)': round(s.maintenanceSpent),
      'Accessories (€)': round(s.accessoriesSpent),
      'Other expenses (€)': round(s.expensesSpent),
      'Total (€)': round(s.totalSpent),
      'Running cost €/km': round(s.runningCostPerKm, 3),
    };
  });
  const summarySheet = XLSX.utils.json_to_sheet(summary);
  summarySheet['!cols'] = Object.keys(summary[0] ?? { Vehicle: '' }).map(k => ({ wch: Math.max(12, k.length + 2) }));
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');

  for (const v of vehicles) {
    // Oldest first reads naturally in a spreadsheet.
    const rows = logs.filter(l => l.vehicle_id === v.id).sort((a, b) => a.date.localeCompare(b.date)).map(logToRow);
    const sheet = rows.length > 0 ? XLSX.utils.json_to_sheet(rows) : XLSX.utils.aoa_to_sheet([['No logs']]);
    sheet['!cols'] = [12, 12, 13, 50, 10, 8, 10, 14, 9, 9, 11, 18, 30].map(wch => ({ wch }));
    if (rows.length > 0) sheet['!autofilter'] = { ref: sheet['!ref'] as string };
    XLSX.utils.book_append_sheet(wb, sheet, sheetName(vehicleDisplayName(v), used));
  }

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as Uint8Array;
}

