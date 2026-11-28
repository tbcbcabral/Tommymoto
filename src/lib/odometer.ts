import { getOdometerNeighbors } from '../db/queries';
import { formatNumber } from './utils';
import { showAlert } from './dialogs';

// More than this between consecutive readings is treated as a probable typo.
const MAX_PLAUSIBLE_JUMP_KM = 10000;

/**
 * Resolves true if the reading fits the vehicle's history, or the user confirms it anyway.
 * Catches an extra or missing digit, which would distort distance, consumption and reminders.
 */
export async function confirmOdometer(vehicleId: string, date: string, odometer: number, excludeId?: string): Promise<boolean> {
  const { before, after } = await getOdometerNeighbors(vehicleId, date, excludeId);
  let problem: string | null = null;
  if (before && odometer < before.odometer) {
    problem = `It is lower than the ${formatNumber(before.odometer)} km logged on ${before.date}.`;
  } else if (after && odometer > after.odometer) {
    problem = `It is higher than the ${formatNumber(after.odometer)} km logged later, on ${after.date}.`;
  } else if (before && odometer - before.odometer > MAX_PLAUSIBLE_JUMP_KM) {
    problem = `That is ${formatNumber(odometer - before.odometer)} km more than the ${formatNumber(before.odometer)} km logged on ${before.date}.`;
  }
  if (!problem) return true;

  return new Promise(resolve => {
    showAlert('Check the odometer', `${formatNumber(odometer)} km looks wrong. ${problem}\n\nSave anyway?`, [
      { text: 'Fix it', style: 'cancel', onPress: () => resolve(false) },
      { text: 'Save anyway', onPress: () => resolve(true) },
    ]);
  });
}
