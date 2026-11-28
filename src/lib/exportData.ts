// Saves the Excel export (see workbook.ts for its layout).
import { Platform } from 'react-native';
import { getAllLogs, Vehicle } from '../db/queries';
import { powerSync } from './powersync/setup';
import { todayISO } from './forms';
import { buildWorkbook } from './workbook';

/** Saves the workbook: a download on web, the share sheet on Android/iOS. */
export async function exportDataAsExcel(): Promise<void> {
  const [vehicles, logs] = await Promise.all([
    powerSync.getAll<Vehicle>('SELECT * FROM vehicles ORDER BY is_archived, is_default DESC, make, model'),
    getAllLogs(),
  ]);
  const bytes = await buildWorkbook(vehicles, logs);
  const fileName = `tommymoto-${todayISO()}.xlsx`;
  const mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: mimeType }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  // Loaded lazily: these native modules are only needed here.
  const { File, Paths } = await import('expo-file-system');
  const Sharing = await import('expo-sharing');
  const file = new File(Paths.cache, fileName);
  if (file.exists) file.delete();
  file.create();
  file.write(new Uint8Array(bytes));
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { dialogTitle: 'Export Tommymoto data', mimeType, UTI: 'org.openxmlformats.spreadsheetml.sheet' });
}
