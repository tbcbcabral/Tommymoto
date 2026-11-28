import type { LogEntry, Reminder } from '../db/queries';
import { sameService } from './services';
import { formatNumber } from './utils';

// Intervals outside these bounds are almost always typos (missing digit in the odometer, etc.).
const MAX_PLAUSIBLE_L100 = 50;

export type VehicleStats = {
  currentOdometer: number;
  totalDistance: number;
  /** Distance-weighted: total litres over all full-to-full intervals / their total km. */
  avgL100km: number;
  fuelCostPerKm: number;
  fuelSpent: number;
  maintenanceSpent: number;
  accessoriesSpent: number;
  expensesSpent: number;
  totalSpent: number;
  /** (fuel + maintenance + other expenses) per km driven; accessories excluded. */
  runningCostPerKm: number;
  spentLast30Days: number;
};

export function computeVehicleStats(logs: LogEntry[], now = new Date()): VehicleStats {
  let maxOdo = 0;
  let minOdo = Infinity;
  const spent = { refuel: 0, maintenance: 0, accessory: 0, expense: 0 };
  let intervalKm = 0, intervalLiters = 0, intervalCost = 0;
  let spentLast30Days = 0;
  const cutoff = now.getTime() - 30 * 24 * 3600 * 1000;

  // Current odometer = most recent reading by date (one mistyped old entry can't inflate it).
  let latest: { date: string; odo: number } | null = null;

  for (const log of logs) {
    spent[log.type] += log.price || 0;
    if (log.odometer && log.odometer > 0 && (!latest || log.date > latest.date || (log.date === latest.date && log.odometer > latest.odo))) {
      latest = { date: log.date, odo: log.odometer };
    }
    if (new Date(log.date).getTime() >= cutoff) spentLast30Days += log.price || 0;
    if (log.odometer && log.odometer > 0) {
      maxOdo = Math.max(maxOdo, log.odometer);
      minOdo = Math.min(minOdo, log.odometer);
    }
    if (log.type === 'refuel' && log.interval_km && log.interval_liters) {
      const l100 = (log.interval_liters / log.interval_km) * 100;
      if (l100 > 0 && l100 < MAX_PLAUSIBLE_L100) {
        intervalKm += log.interval_km;
        intervalLiters += log.interval_liters;
        intervalCost += log.interval_cost || 0;
      }
    }
  }

  const totalDistance = minOdo !== Infinity && maxOdo > minOdo ? maxOdo - minOdo : 0;
  const runningSpent = spent.refuel + spent.maintenance + spent.expense;

  return {
    currentOdometer: latest?.odo ?? 0,
    totalDistance,
    avgL100km: intervalKm > 0 ? (intervalLiters / intervalKm) * 100 : 0,
    fuelCostPerKm: intervalKm > 0 ? intervalCost / intervalKm : 0,
    fuelSpent: spent.refuel,
    maintenanceSpent: spent.maintenance,
    accessoriesSpent: spent.accessory,
    expensesSpent: spent.expense,
    totalSpent: spent.refuel + spent.maintenance + spent.accessory + spent.expense,
    runningCostPerKm: totalDistance > 0 ? runningSpent / totalDistance : 0,
    spentLast30Days,
  };
}

/** Most recent maintenance (by odometer and by date) that included this service. */
export function lastServiceFor(logs: LogEntry[], serviceType: string) {
  let odometer: number | null = null;
  let date: Date | null = null;
  for (const log of logs) {
    if (log.type !== 'maintenance') continue;
    if (!log.service_items?.some(i => sameService(i.service_type, serviceType))) continue;
    if (log.odometer != null && (odometer === null || log.odometer > odometer)) odometer = log.odometer;
    const d = new Date(log.date);
    if (!isNaN(d.getTime()) && (date === null || d > date)) date = d;
  }
  return { odometer, date };
}

export type ReminderStatus = 'ok' | 'warning' | 'overdue';
export type EvaluatedReminder = Reminder & {
  status: ReminderStatus;
  message: string;
  /** Short badge text, e.g. "+2 893 km", "in 300 km", "due 12 Mar". */
  headline: string;
  /** 0..1+ share of the interval used (km or time, whichever is further along). */
  progress: number;
  neverDone: boolean;
  lastOdometer: number | null;
  lastDate: Date | null;
};

const WARN_DAYS_BEFORE = 30;
const rank: Record<ReminderStatus, number> = { ok: 0, warning: 1, overdue: 2 };
const worst = (a: ReminderStatus, b: ReminderStatus) => (rank[b] > rank[a] ? b : a);

const addMonths = (d: Date, months: number) => {
  const r = new Date(d);
  r.setMonth(r.getMonth() + months);
  return r;
};
const fmtDate = (d: Date) => d.toISOString().slice(0, 10);

/** Status of one reminder for one vehicle, by distance and/or time since the service was last done. */
export function evaluateReminder(r: Reminder, vehicleLogs: LogEntry[], currentOdo: number, now = new Date()): EvaluatedReminder {
  const last = lastServiceFor(vehicleLogs, r.service_type);
  const msgs: string[] = [];
  let status: ReminderStatus = 'ok';
  let progress = 0;
  let headline = '';
  const fmtKm = (n: number) => formatNumber(Math.round(n));

  if (r.interval_kms) {
    if (last.odometer === null) {
      status = worst(status, 'warning');
      msgs.push('🛣️ Never performed');
    } else {
      const target = last.odometer + r.interval_kms;
      const warnAt = target - (r.notify_before_kms || 0);
      progress = Math.max(progress, (currentOdo - last.odometer) / r.interval_kms);
      headline = currentOdo >= target ? `+${fmtKm(currentOdo - target)} km` : `in ${fmtKm(target - currentOdo)} km`;
      if (currentOdo >= target) {
        status = worst(status, 'overdue');
        msgs.push(`🛣️ OVERDUE by ${currentOdo - target} km (target ${target} km)`);
      } else if (currentOdo >= warnAt) {
        status = worst(status, 'warning');
        msgs.push(`🛣️ Due in ${target - currentOdo} km (target ${target} km)`);
      } else {
        msgs.push(`🛣️ ${target - currentOdo} km remaining`);
      }
    }
  }

  if (r.interval_months) {
    if (last.date === null) {
      status = worst(status, 'warning');
      msgs.push(`⏳ Every ${r.interval_months} months, never performed`);
    } else {
      const due = addMonths(last.date, r.interval_months);
      const spanMs = due.getTime() - last.date.getTime();
      progress = Math.max(progress, spanMs > 0 ? (now.getTime() - last.date.getTime()) / spanMs : 0);
      if (!headline) headline = due < now ? `since ${fmtDate(due)}` : `due ${fmtDate(due)}`;
      const daysLeft = Math.ceil((due.getTime() - now.getTime()) / (24 * 3600 * 1000));
      if (daysLeft < 0) {
        status = worst(status, 'overdue');
        msgs.push(`⏳ OVERDUE since ${fmtDate(due)}`);
      } else if (daysLeft <= WARN_DAYS_BEFORE) {
        status = worst(status, 'warning');
        msgs.push(`⏳ Due in ${daysLeft} days (${fmtDate(due)})`);
      } else {
        msgs.push(`⏳ Due ${fmtDate(due)}`);
      }
    }
  }

  const neverDone = last.odometer === null && last.date === null;
  return {
    ...r, status, message: msgs.join('\n') || 'No interval set',
    headline: neverDone ? 'no record' : headline, progress, neverDone,
    lastOdometer: last.odometer, lastDate: last.date,
  };
}
