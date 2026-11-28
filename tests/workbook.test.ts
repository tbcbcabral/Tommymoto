/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { buildWorkbook } from '../src/lib/workbook';
import { makeLogs, refuel, VEHICLES } from './fixtures';

test('workbook has a summary sheet and one sheet per vehicle', async () => {
  const vehicles = VEHICLES.map(v => ({ ...v, year: 2020, license_plate: '', is_default: 0, is_archived: 0 })) as any;
  const logs = makeLogs({
    refuels: [refuel('a', '2026-01-01', 1000, 10, 20), refuel('b', '2026-01-05', 1200, 8, 16)] as any,
    maintenance: [{ id: 'm', vehicle_id: 'v2', date: '2025-05-01', odometer: 90000, garage: 'Oficina', receipt_image_uri: '' }] as any,
    serviceItems: [{ maintenance_event_id: 'm', service_type: 'Oil change', price: 60, note: '5W30' }],
  });

  const wb = XLSX.read(await buildWorkbook(vehicles, logs), { type: 'array' });
  // "/" is not allowed in sheet names and is replaced.
  assert.deepEqual(wb.SheetNames, ['Summary', 'XR', 'Skoda Octavia RS']);

  const xr = XLSX.utils.sheet_to_json<any>(wb.Sheets['XR']);
  assert.equal(xr.length, 2);
  assert.equal(xr[0].Date, '2026-01-01'); // oldest first
  assert.equal(xr[1]['L/100km'], 4);

  const skoda = XLSX.utils.sheet_to_json<any>(wb.Sheets['Skoda Octavia RS']);
  assert.equal(skoda[0].Description, 'Oil change (€60) - 5W30');
  assert.equal(skoda[0]['Garage / Shop'], 'Oficina');

  const summary = XLSX.utils.sheet_to_json<any>(wb.Sheets['Summary']);
  assert.equal(summary.find((r: any) => r.Vehicle === 'XR')['Fuel (€)'], 36);
});
