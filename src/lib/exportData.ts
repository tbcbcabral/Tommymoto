import { Platform } from 'react-native';
import { exportAllData } from '../db/queries';

/** Saves a JSON snapshot of all data: a download on web, the share sheet on Android/iOS. */
export async function exportDataAsJson(): Promise<void> {
  const data = await exportAllData();
  const json = JSON.stringify(data, null, 2);
  const fileName = `tommymoto-backup-${data.exported_at.slice(0, 10)}.json`;

  if (Platform.OS === 'web') {
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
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
  file.write(json);
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(file.uri, { dialogTitle: 'Export Tommymoto data', mimeType: 'application/json', UTI: 'public.json' });
}
