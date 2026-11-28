// Data access for the local PowerSync database.
//
// Every write goes to the local SQLite database only. PowerSync queues the change and
// uploads it to Supabase (see lib/powersync/SupabaseConnector.ts), and streams server
// changes back down. That works offline and keeps one source of truth.
import 'react-native-get-random-values';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../lib/supabase';
import { powerSync } from '../lib/powersync/setup';
import { buildLogs, LOG_SOURCE_QUERIES, ServiceItemRow, VehicleNameRow } from '../lib/logs';

// --- Types -----------------------------------------------------------------

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  license_plate: string;
  year: number;
  alias: string;
  is_default: number;
  default_fuel_type: string;
  profile_photo_uri: string;
  is_archived: number;
  user_id?: string;
}

export type RefuelingEvent = {
  id: string;
  vehicle_id: string;
  date: string;
  liters: number;
  fuel_type: string;
  petrol_station_brand: string;
  total_price: number;
  odometer: number;
  is_full_tank: number;
  receipt_image_uri?: string;
};

export type ServiceItemInput = { service_type: string; price: number; note?: string };

export type MaintenanceEvent = {
  id: string;
  vehicle_id: string;
  date: string;
  garage: string;
  odometer: number;
  receipt_image_uri: string;
  items?: ServiceItemInput[];
};

export type Accessory = {
  id: string;
  vehicle_id: string;
  name: string;
  price: number;
  shop: string;
  date: string;
  receipt_image_uri: string;
};

export type Expense = {
  id: string;
  vehicle_id: string;
  expense_type: string;
  price: number;
  date: string;
  notes: string;
  receipt_image_uri?: string;
};

export type Reminder = {
  id: string;
  vehicle_id: string;
  service_type: string;
  interval_kms: number | null;
  notify_before_kms: number | null;
  interval_months: number | null;
  repeat_interval_days: number | null;
  active_notification_ids?: string | null;
  created_at?: string;
  vehicle_name?: string;
};

export type LogType = 'refuel' | 'maintenance' | 'accessory' | 'expense';

export type LogEntry = {
  id: string;
  type: LogType;
  vehicle_id: string;
  vehicle_name: string;
  date: string;
  title: string;
  subtitle: string;
  price: number;
  brand?: string;
  liters?: number;
  odometer?: number;
  is_full_tank?: boolean;
  /** L/100km for the full-tank interval ending at this refuel. */
  consumption?: number;
  cost_per_km?: number;
  /** Raw interval totals, so averages can be weighted by distance. */
  interval_km?: number;
  interval_liters?: number;
  interval_cost?: number;
  service_items?: ServiceItemInput[];
  raw_event?: any;
};

/** Log ids are prefixed by type so screens can route edits/deletes. */
export const LOG_ID_PREFIX: Record<LogType, string> = {
  refuel: 'refuel-',
  maintenance: 'maint-',
  accessory: 'acc-',
  expense: 'exp-',
};

export const stripLogPrefix = (logId: string) => logId.replace(/^(refuel|maint|acc|exp)-/, '');

// --- Helpers ---------------------------------------------------------------

const getUserId = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  return session?.user?.id ?? null;
};

const orNull = <T,>(v: T | undefined | null | '') => (v === undefined || v === '' ? null : v);

// --- Vehicles --------------------------------------------------------------

export const addVehicle = async (vehicle: Omit<Vehicle, 'id' | 'is_archived' | 'user_id'>) => {
  const id = uuidv4();
  await powerSync.execute(
    `INSERT INTO vehicles (id, user_id, make, model, license_plate, year, alias, is_default, default_fuel_type, profile_photo_uri, is_archived)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [
      id, await getUserId(), vehicle.make || '', vehicle.model || '', orNull(vehicle.license_plate),
      vehicle.year, orNull(vehicle.alias), vehicle.is_default ? 1 : 0,
      orNull(vehicle.default_fuel_type), orNull(vehicle.profile_photo_uri),
    ]
  );
  return id;
};

export const getVehicle = (id: string) => powerSync.get<Vehicle>('SELECT * FROM vehicles WHERE id = ?', [id]);

const VEHICLE_EDITABLE = ['make', 'model', 'license_plate', 'year', 'alias', 'default_fuel_type', 'profile_photo_uri'] as const;
type VehicleEditable = Pick<Vehicle, (typeof VEHICLE_EDITABLE)[number]>;

export const updateVehicle = async (id: string, vehicle: Partial<VehicleEditable>) => {
  // Only whitelisted keys reach the SQL string.
  const keys = VEHICLE_EDITABLE.filter(k => k in vehicle);
  if (keys.length === 0) return;
  await powerSync.execute(
    `UPDATE vehicles SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`,
    [...keys.map(k => orNull(vehicle[k] as any)), id]
  );
};

export const setDefaultVehicle = (id: string) =>
  powerSync.writeTransaction(async (tx) => {
    await tx.execute('UPDATE vehicles SET is_default = 0 WHERE is_default != 0 AND id != ?', [id]);
    await tx.execute('UPDATE vehicles SET is_default = 1 WHERE id = ?', [id]);
  });

export const archiveVehicle = (id: string) =>
  powerSync.execute('UPDATE vehicles SET is_archived = 1, is_default = 0 WHERE id = ?', [id]);

export const restoreVehicle = (id: string) =>
  powerSync.execute('UPDATE vehicles SET is_archived = 0 WHERE id = ?', [id]);

/** Deletes a vehicle and everything logged for it. */
export const permanentlyDeleteVehicle = (id: string) =>
  powerSync.writeTransaction(async (tx) => {
    await tx.execute(
      'DELETE FROM service_items WHERE maintenance_event_id IN (SELECT id FROM maintenance_events WHERE vehicle_id = ?)',
      [id]
    );
    for (const table of ['maintenance_events', 'refueling_events', 'accessories', 'expenses', 'reminders']) {
      await tx.execute(`DELETE FROM ${table} WHERE vehicle_id = ?`, [id]);
    }
    await tx.execute('DELETE FROM vehicles WHERE id = ?', [id]);
  });

// --- Refueling -------------------------------------------------------------

type RefuelInput = Omit<RefuelingEvent, 'id'>;
const refuelParams = (e: RefuelInput) => [
  e.vehicle_id, e.date, e.liters, orNull(e.fuel_type), orNull(e.petrol_station_brand),
  e.total_price, e.odometer, e.is_full_tank ?? 1, orNull(e.receipt_image_uri),
];

export const addRefuelingEvent = async (event: RefuelInput) => {
  const id = uuidv4();
  await powerSync.execute(
    `INSERT INTO refueling_events (vehicle_id, date, liters, fuel_type, petrol_station_brand, total_price, odometer, is_full_tank, receipt_image_uri, id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [...refuelParams(event), id]
  );
  return id;
};

export const getRefuelingEvent = (id: string) =>
  powerSync.get<RefuelingEvent>('SELECT * FROM refueling_events WHERE id = ?', [id]);

export const updateRefuelingEvent = (id: string, event: RefuelInput) =>
  powerSync.execute(
    `UPDATE refueling_events SET vehicle_id=?, date=?, liters=?, fuel_type=?, petrol_station_brand=?, total_price=?, odometer=?, is_full_tank=?, receipt_image_uri=? WHERE id=?`,
    [...refuelParams(event), id]
  );

// --- Maintenance -----------------------------------------------------------

type MaintenanceInput = Omit<MaintenanceEvent, 'id'>;

const insertServiceItems = async (tx: { execute: typeof powerSync.execute }, eventId: string, items: ServiceItemInput[] = []) => {
  for (const item of items) {
    await tx.execute(
      `INSERT INTO service_items (id, maintenance_event_id, service_type, price, note) VALUES (?, ?, ?, ?, ?)`,
      [uuidv4(), eventId, item.service_type || 'General Service', item.price || 0, orNull(item.note)]
    );
  }
};

export const addMaintenanceEvent = async (event: MaintenanceInput) => {
  const id = uuidv4();
  await powerSync.writeTransaction(async (tx) => {
    await tx.execute(
      `INSERT INTO maintenance_events (id, vehicle_id, date, garage, odometer, receipt_image_uri) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, event.vehicle_id, event.date, orNull(event.garage), event.odometer, orNull(event.receipt_image_uri)]
    );
    await insertServiceItems(tx, id, event.items);
  });
  return id;
};

export const getMaintenanceEvent = async (id: string): Promise<MaintenanceEvent> => {
  const event = await powerSync.get<MaintenanceEvent>('SELECT * FROM maintenance_events WHERE id = ?', [id]);
  const items = await powerSync.getAll<ServiceItemInput>('SELECT * FROM service_items WHERE maintenance_event_id = ?', [id]);
  return { ...event, items };
};

export const updateMaintenanceEvent = (id: string, event: MaintenanceInput) =>
  powerSync.writeTransaction(async (tx) => {
    await tx.execute(
      `UPDATE maintenance_events SET vehicle_id=?, date=?, garage=?, odometer=?, receipt_image_uri=? WHERE id=?`,
      [event.vehicle_id, event.date, orNull(event.garage), event.odometer, orNull(event.receipt_image_uri), id]
    );
    await tx.execute(`DELETE FROM service_items WHERE maintenance_event_id=?`, [id]);
    await insertServiceItems(tx, id, event.items);
  });

// --- Accessories -----------------------------------------------------------

type AccessoryInput = Omit<Accessory, 'id'>;
const accessoryParams = (a: AccessoryInput) => [
  a.vehicle_id, a.name || '', a.price, orNull(a.shop), a.date, orNull(a.receipt_image_uri),
];

export const addAccessory = async (accessory: AccessoryInput) => {
  const id = uuidv4();
  await powerSync.execute(
    `INSERT INTO accessories (vehicle_id, name, price, shop, date, receipt_image_uri, id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [...accessoryParams(accessory), id]
  );
  return id;
};

export const getAccessory = (id: string) => powerSync.get<Accessory>('SELECT * FROM accessories WHERE id = ?', [id]);

export const updateAccessory = (id: string, accessory: AccessoryInput) =>
  powerSync.execute(
    `UPDATE accessories SET vehicle_id=?, name=?, price=?, shop=?, date=?, receipt_image_uri=? WHERE id=?`,
    [...accessoryParams(accessory), id]
  );

// --- Expenses --------------------------------------------------------------

type ExpenseInput = Omit<Expense, 'id'>;
const expenseParams = (e: ExpenseInput) => [
  e.vehicle_id, e.expense_type, e.price, e.date, orNull(e.notes), orNull(e.receipt_image_uri),
];

export const addExpense = async (expense: ExpenseInput) => {
  const id = uuidv4();
  await powerSync.execute(
    `INSERT INTO expenses (vehicle_id, expense_type, price, date, notes, receipt_image_uri, id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [...expenseParams(expense), id]
  );
  return id;
};

export const getExpense = (id: string) => powerSync.get<Expense>('SELECT * FROM expenses WHERE id = ?', [id]);

export const updateExpense = (id: string, expense: ExpenseInput) =>
  powerSync.execute(
    `UPDATE expenses SET vehicle_id=?, expense_type=?, price=?, date=?, notes=?, receipt_image_uri=? WHERE id=?`,
    [...expenseParams(expense), id]
  );

// --- Logs ------------------------------------------------------------------

/** One-shot (non-reactive) log list for code outside React, e.g. reminder evaluation. */
export const getAllLogs = async (): Promise<LogEntry[]> => {
  const [refuels, maintenance, accessories, expenses, serviceItems, vehicles] = await Promise.all([
    powerSync.getAll<RefuelingEvent>(LOG_SOURCE_QUERIES.refuels),
    powerSync.getAll<MaintenanceEvent>(LOG_SOURCE_QUERIES.maintenance),
    powerSync.getAll<Accessory>(LOG_SOURCE_QUERIES.accessories),
    powerSync.getAll<Expense>(LOG_SOURCE_QUERIES.expenses),
    powerSync.getAll<ServiceItemRow>(LOG_SOURCE_QUERIES.serviceItems),
    powerSync.getAll<VehicleNameRow>(LOG_SOURCE_QUERIES.vehicles),
  ]);
  return buildLogs({ refuels, maintenance, accessories, expenses, serviceItems, vehicles });
};

export const deleteLog = async (logId: string) => {
  const id = stripLogPrefix(logId);
  if (logId.startsWith(LOG_ID_PREFIX.refuel)) {
    await powerSync.execute('DELETE FROM refueling_events WHERE id = ?', [id]);
  } else if (logId.startsWith(LOG_ID_PREFIX.maintenance)) {
    await powerSync.writeTransaction(async (tx) => {
      await tx.execute('DELETE FROM service_items WHERE maintenance_event_id = ?', [id]);
      await tx.execute('DELETE FROM maintenance_events WHERE id = ?', [id]);
    });
  } else if (logId.startsWith(LOG_ID_PREFIX.accessory)) {
    await powerSync.execute('DELETE FROM accessories WHERE id = ?', [id]);
  } else if (logId.startsWith(LOG_ID_PREFIX.expense)) {
    await powerSync.execute('DELETE FROM expenses WHERE id = ?', [id]);
  }
};

// Identifiers can't be bound as SQL parameters, so only allow known table/column pairs.
const UNIQUE_VALUE_COLUMNS = {
  maintenance_events: ['garage'],
  service_items: ['service_type'],
  refueling_events: ['petrol_station_brand'],
  accessories: ['shop', 'name'],
  expenses: ['expense_type'],
} as const;
type UniqueValueTable = keyof typeof UNIQUE_VALUE_COLUMNS;

export const getUniqueValues = async <T extends UniqueValueTable>(
  table: T,
  column: (typeof UNIQUE_VALUE_COLUMNS)[T][number]
): Promise<string[]> => {
  if (!(UNIQUE_VALUE_COLUMNS[table] as readonly string[]).includes(column)) {
    throw new Error(`getUniqueValues: ${table}.${column} is not allowed`);
  }
  const data = await powerSync.getAll<{ val: string }>(
    `SELECT DISTINCT ${column} as val FROM ${table} WHERE ${column} IS NOT NULL AND ${column} != ''`
  );
  return data.map(d => d.val).sort((a, b) => a.localeCompare(b));
};

// --- Reminders -------------------------------------------------------------

export const REMINDERS_QUERY = `
  SELECT r.*, COALESCE(NULLIF(v.alias, ''), TRIM(COALESCE(v.make, '') || ' ' || COALESCE(v.model, ''))) AS vehicle_name
  FROM reminders r LEFT JOIN vehicles v ON v.id = r.vehicle_id
  ORDER BY r.created_at DESC`;

export const getReminders = () => powerSync.getAll<Reminder>(REMINDERS_QUERY);

type ReminderInput = Omit<Reminder, 'id' | 'created_at' | 'vehicle_name'>;

export const addReminder = async (reminder: ReminderInput) => {
  const id = uuidv4();
  await powerSync.execute(
    `INSERT INTO reminders (id, vehicle_id, service_type, interval_kms, notify_before_kms, interval_months, repeat_interval_days, active_notification_ids, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, reminder.vehicle_id, reminder.service_type, reminder.interval_kms, reminder.notify_before_kms,
     reminder.interval_months, reminder.repeat_interval_days, reminder.active_notification_ids ?? null, new Date().toISOString()]
  );
  return id;
};

const REMINDER_EDITABLE = ['vehicle_id', 'service_type', 'interval_kms', 'notify_before_kms', 'interval_months', 'repeat_interval_days'] as const;

export const updateReminder = async (id: string, reminder: Partial<Pick<Reminder, (typeof REMINDER_EDITABLE)[number]>>) => {
  const keys = REMINDER_EDITABLE.filter(k => k in reminder);
  if (keys.length === 0) return;
  await powerSync.execute(
    `UPDATE reminders SET ${keys.map(k => `${k} = ?`).join(', ')} WHERE id = ?`,
    [...keys.map(k => reminder[k] ?? null), id]
  );
};

export const updateReminderNotifications = (id: string, active_notification_ids: string | null) =>
  powerSync.execute('UPDATE reminders SET active_notification_ids = ? WHERE id = ?', [active_notification_ids, id]);

export const deleteReminder = async (id: string) => {
  const data = await powerSync.getOptional<Reminder>('SELECT active_notification_ids FROM reminders WHERE id = ?', [id]);
  if (data?.active_notification_ids) {
    const { cancelReminderNotifications } = await import('../lib/notifications');
    await cancelReminderNotifications(data.active_notification_ids);
  }
  await powerSync.execute('DELETE FROM reminders WHERE id = ?', [id]);
};

// --- Odometer sanity check --------------------------------------------------

/**
 * Readings just before and after `date` for a vehicle (refuels and maintenance),
 * ignoring the record being edited. Used to catch typos like an extra digit.
 */
export const getOdometerNeighbors = async (vehicleId: string, date: string, excludeId?: string) => {
  const rows = await powerSync.getAll<{ date: string; odometer: number }>(
    `SELECT date, odometer FROM (
       SELECT id, date, odometer FROM refueling_events WHERE vehicle_id = ?
       UNION ALL SELECT id, date, odometer FROM maintenance_events WHERE vehicle_id = ?
     ) WHERE odometer > 0 AND id != ? ORDER BY date, odometer`,
    [vehicleId, vehicleId, excludeId ?? '']
  );
  const before = rows.filter(r => r.date <= date).at(-1) ?? null;
  const after = rows.find(r => r.date > date) ?? null;
  return { before, after };
};
