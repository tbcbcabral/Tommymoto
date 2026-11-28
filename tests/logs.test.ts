/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeLogs, refuel } from './fixtures';

test('full-to-full consumption includes partial fills in between', () => {
  const logs = makeLogs({
    refuels: [refuel('a', '2026-01-01', 1000, 10, 20), refuel('b', '2026-01-05', 1100, 2, 4, 0), refuel('c', '2026-01-10', 1200, 8, 16)] as any,
  });
  const c = logs.find(l => l.id === 'refuel-c')!;
  assert.equal(c.interval_km, 200);
  assert.equal(c.interval_liters, 10);
  assert.ok(Math.abs(c.consumption! - 5) < 1e-9);
  assert.ok(Math.abs(c.cost_per_km! - 0.1) < 1e-9);
  // The first fill and the partial fill have no interval of their own.
  assert.equal(logs.find(l => l.id === 'refuel-a')!.consumption, undefined);
  assert.equal(logs.find(l => l.id === 'refuel-b')!.consumption, undefined);
});

test('logs are newest first and every type is included', () => {
  const logs = makeLogs({
    refuels: [refuel('a', '2026-01-01', 1000, 10, 20)] as any,
    maintenance: [{ id: 'm', vehicle_id: 'v1', date: '2026-02-01', odometer: 1100, garage: 'X', receipt_image_uri: '' }] as any,
    serviceItems: [{ maintenance_event_id: 'm', service_type: 'Oil change', price: 30 }],
    accessories: [{ id: 'acc', vehicle_id: 'v1', name: 'Box', price: 100, shop: '', date: '2026-03-01', receipt_image_uri: '' }] as any,
    expenses: [{ id: 'e', vehicle_id: 'v2', expense_type: 'Insurance', price: 200, date: '2026-04-01', notes: '' }] as any,
  });
  assert.deepEqual(logs.map(l => l.id), ['exp-e', 'acc-acc', 'maint-m', 'refuel-a']);
  const m = logs.find(l => l.id === 'maint-m')!;
  assert.equal(m.price, 30);
  assert.equal(m.service_items?.[0].service_type, 'Oil change');
  assert.equal(logs.find(l => l.id === 'exp-e')!.vehicle_name, 'Skoda Octavia/RS');
});
