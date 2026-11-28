// Schedules local notifications for reminders. Status shown on screen is computed by
// evaluateReminder() in stats.ts; this file only decides when to (re)schedule nagging.
import { Platform } from 'react-native';
import { getReminders, getAllLogs, updateReminderNotifications } from '../db/queries';
import { cancelReminderNotifications, scheduleRepeatingBatch } from './notifications';
import { lastServiceFor } from './stats';
import { sameService } from './services';

// expo-notifications can't schedule local notifications on web.
const notificationsSupported = Platform.OS !== 'web';

const vehicleLogs = async (vehicleId: string) => (await getAllLogs()).filter(l => l.vehicle_id === vehicleId);

/** Starts nagging for km-based reminders whose warning threshold has been crossed. */
export const evaluateAndTriggerDistanceReminders = async (vehicleId: string, currentOdo: number) => {
  if (!notificationsSupported) return;
  const reminders = (await getReminders()).filter(r => r.vehicle_id === vehicleId && r.interval_kms);
  if (reminders.length === 0) return;
  const logs = await vehicleLogs(vehicleId);

  for (const r of reminders) {
    const { odometer: lastOdo } = lastServiceFor(logs, r.service_type);
    if (lastOdo === null) continue; // never performed: no baseline to measure from
    const warnAt = lastOdo + (r.interval_kms || 0) - (r.notify_before_kms || 0);
    // Only schedule once; the ids are cleared when the service is logged.
    if (currentOdo >= warnAt && !r.active_notification_ids) {
      const ids = await scheduleRepeatingBatch(r.vehicle_name || 'Vehicle', r.service_type, new Date(), r.repeat_interval_days);
      await updateReminderNotifications(r.id, ids);
    }
  }
};

/** A service was done: stop nagging and, for time-based reminders, schedule the next due date. */
export const handleMaintenanceLogged = async (vehicleId: string, serviceTypes: string[]) => {
  if (!notificationsSupported) return;
  const reminders = (await getReminders()).filter(r => r.vehicle_id === vehicleId);

  for (const r of reminders) {
    if (!serviceTypes.some(t => sameService(t, r.service_type))) continue;
    if (r.active_notification_ids) {
      await cancelReminderNotifications(r.active_notification_ids);
      await updateReminderNotifications(r.id, null);
    }
    if (r.interval_months) {
      const start = new Date();
      start.setMonth(start.getMonth() + r.interval_months);
      const ids = await scheduleRepeatingBatch(r.vehicle_name || 'Vehicle', r.service_type, start, r.repeat_interval_days);
      await updateReminderNotifications(r.id, ids);
    }
  }
};

/** Schedules notifications for a new or edited reminder, based on when the service was last done. */
export async function initializeReminder(reminderId: string) {
  if (!notificationsSupported) return;
  const r = (await getReminders()).find(rem => rem.id === reminderId);
  if (!r) return;
  if (r.active_notification_ids) {
    await cancelReminderNotifications(r.active_notification_ids);
    await updateReminderNotifications(r.id, null);
  }

  const logs = await vehicleLogs(r.vehicle_id);
  if (r.interval_months) {
    const last = lastServiceFor(logs, r.service_type).date ?? new Date();
    const start = new Date(last);
    start.setMonth(start.getMonth() + r.interval_months);
    if (start.getTime() < Date.now()) start.setTime(Date.now()); // already due: start now
    const ids = await scheduleRepeatingBatch(r.vehicle_name || 'Vehicle', r.service_type, start, r.repeat_interval_days);
    await updateReminderNotifications(r.id, ids);
  }
  if (r.interval_kms) {
    const currentOdo = logs.reduce((max, l) => Math.max(max, l.odometer || 0), 0);
    await evaluateAndTriggerDistanceReminders(r.vehicle_id, currentOdo);
  }
}
