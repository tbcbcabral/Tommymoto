/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeVehicleStats, evaluateReminder } from '../src/lib/stats';
import { sameService, canonicalServiceName } from '../src/lib/services';
import { makeLogs, refuel } from './fixtures';

const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

// Intervals: 1000->1050 (50 km, 5 L = 10 L/100) and 1050->1550 (500 km, 20 L = 4 L/100).
const logs = makeLogs({
  refuels: [refuel('a', '2026-01-01', 1000, 10, 20), refuel('b', '2026-01-02', 1050, 5, 10), refuel('c', '2026-02-01', 1550, 20, 40)] as any,
  maintenance: [{ id: 'm1', vehicle_id: 'v1', date: '2025-06-01', odometer: 900, garage: 'X', receipt_image_uri: '' }] as any,
  serviceItems: [{ maintenance_event_id: 'm1', service_type: 'óleo', price: 30 }],
  accessories: [{ id: 'a1', vehicle_id: 'v1', name: 'Box', price: 100, shop: '', date: '2026-01-05', receipt_image_uri: '' }] as any,
  expenses: [{ id: 'e1', vehicle_id: 'v1', expense_type: 'Insurance', price: 200, date: '2026-01-10', notes: '' }] as any,
});
const now = new Date('2026-02-10');

test('average consumption is weighted by distance, not by fill-up', () => {
  const s = computeVehicleStats(logs, now);
  near(s.avgL100km, (25 / 550) * 100); // naive per-fill average would be 7.0
  near(s.fuelCostPerKm, 50 / 550);
});

test('spending is split by category', () => {
  const s = computeVehicleStats(logs, now);
  assert.deepEqual(
    [s.fuelSpent, s.maintenanceSpent, s.accessoriesSpent, s.expensesSpent, s.totalSpent],
    [70, 30, 100, 200, 400]
  );
  assert.equal(s.totalDistance, 650);
  assert.equal(s.currentOdometer, 1550);
  near(s.runningCostPerKm, 300 / 650); // accessories excluded
  assert.equal(s.spentLast30Days, 40);
});

test('implausible consumption intervals are ignored', () => {
  const s = computeVehicleStats(makeLogs({ refuels: [refuel('a', '2026-01-01', 1000, 10, 20), refuel('b', '2026-01-02', 1010, 30, 60)] as any }), now);
  assert.equal(s.avgL100km, 0); // 300 L/100km is a data-entry error
});

test('reminders: km and time, matching legacy Portuguese service names', () => {
  const r = evaluateReminder(
    { id: 'r', vehicle_id: 'v1', service_type: 'Oil change', interval_kms: 500, notify_before_kms: 100, interval_months: 6, repeat_interval_days: 7 },
    logs, 1550, now
  );
  assert.equal(r.status, 'overdue');
  assert.match(r.message, /OVERDUE by 150 km/);
  assert.match(r.message, /OVERDUE since 2025-12-01/);
});

test('reminders: warning window and never performed', () => {
  const warn = evaluateReminder(
    { id: 'r', vehicle_id: 'v1', service_type: 'Oil change', interval_kms: 700, notify_before_kms: 100, interval_months: null, repeat_interval_days: null },
    logs, 1550, now
  );
  assert.equal(warn.status, 'warning');
  assert.match(warn.message, /Due in 50 km/);
  const never = evaluateReminder(
    { id: 'r', vehicle_id: 'v1', service_type: 'Spark plugs replacement', interval_kms: 6000, notify_before_kms: 0, interval_months: null, repeat_interval_days: null },
    logs, 1550, now
  );
  assert.match(never.message, /Never performed/);
});

test('service names are canonicalised', () => {
  assert.equal(canonicalServiceName('  MUDANÇA DE ÓLEO '), 'Oil change');
  assert.equal(canonicalServiceName('chain LUBRICATION'), 'Chain lubrication');
  assert.ok(sameService('óleo', 'oil change'));
  assert.ok(!sameService('Oil filter change', 'Oil change'));
  assert.equal(canonicalServiceName('Man hours'), 'Labor');
  assert.equal(canonicalServiceName('labor cost'), 'Labor');
  assert.equal(canonicalServiceName('cdi'), 'CDI');
  assert.equal(canonicalServiceName('Anticongelante'), 'Coolant');
  assert.equal(canonicalServiceName('Spark plugs replacement'), 'Spark plugs');
  assert.equal(canonicalServiceName('Rela   egr'), 'Rela egr'); // unknown: tidied, kept
});

test('reminder headline, progress and last-done details', () => {
  const r = evaluateReminder(
    { id: 'r', vehicle_id: 'v1', service_type: 'Oil change', interval_kms: 500, notify_before_kms: 100, interval_months: null, repeat_interval_days: null },
    logs, 1550, now
  );
  assert.equal(r.headline, '+150 km');
  assert.ok(Math.abs(r.progress - 650 / 500) < 1e-9);
  assert.equal(r.lastOdometer, 900);
  assert.equal(r.neverDone, false);
  const never = evaluateReminder(
    { id: 'x', vehicle_id: 'v1', service_type: 'Brake fluid', interval_kms: 1000, notify_before_kms: 0, interval_months: null, repeat_interval_days: null },
    logs, 1550, now
  );
  assert.equal(never.headline, 'no record');
  assert.equal(never.neverDone, true);
});

test('current odometer is the latest reading by date, not the highest', () => {
  const typo = makeLogs({ refuels: [refuel('a', '2026-01-01', 1000, 10, 20), refuel('t', '2026-01-02', 99999, 5, 10), refuel('c', '2026-02-01', 1550, 20, 40)] as any });
  assert.equal(computeVehicleStats(typo, now).currentOdometer, 1550);
});
