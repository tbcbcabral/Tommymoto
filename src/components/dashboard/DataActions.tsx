import { useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useStatus } from '@powersync/react';
import * as Updates from 'expo-updates';
import { redownloadFromServer } from '../../lib/powersync/connection';
import { exportDataAsJson } from '../../lib/exportData';
import { showAlert } from '../../lib/dialogs';

const notify = (title: string, message: string) => showAlert(title, message);
const confirm = (title: string, message: string, onOk: () => void) =>
  showAlert(title, message, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Continuar', onPress: onOk }]);

function SyncStatusLine() {
  const theme = useTheme();
  const status = useStatus();
  const uploading = status.dataFlowStatus?.uploading;
  const downloading = status.dataFlowStatus?.downloading;
  const last = status.lastSyncedAt;

  let text = 'Offline: changes are saved on this device and upload when online.';
  if (status.connected) {
    text = uploading ? 'Uploading changes…' : downloading ? 'Downloading…' : `Synced${last ? ` · ${last.toLocaleString()}` : ''}`;
  }
  return (
    <Text variant="bodySmall" style={[styles.status, { color: status.connected ? theme.colors.primary : theme.colors.onSurfaceVariant }]}>
      {status.connected ? '☁️ ' : '📴 '}{text}
    </Text>
  );
}

export function DataActions() {
  const [busy, setBusy] = useState<null | 'download' | 'export' | 'update'>(null);

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e: any) {
      notify('Erro', e?.message || String(e));
    } finally {
      setBusy(null);
    }
  };

  const handleRedownload = () =>
    confirm('Descarregar da nuvem', 'Substitui a cópia local por todos os dados guardados no Supabase. Use só se algo parecer em falta.', () =>
      run('download', async () => {
        const res = await redownloadFromServer();
        notify(res.ok ? 'Concluído' : 'Aviso', res.message);
      })
    );

  const handleUpdate = () =>
    run('update', async () => {
      if (Platform.OS === 'web') {
        window.location.reload();
        return;
      }
      const update = await Updates.checkForUpdateAsync();
      if (!update.isAvailable) return notify('No updates', 'You are running the latest version of the app.');
      await Updates.fetchUpdateAsync();
      showAlert('Update downloaded', 'The app will now restart to apply the update.', [{ text: 'OK', onPress: () => Updates.reloadAsync() }]);
    });

  return (
    <View style={styles.container}>
      <SyncStatusLine />
      <Button mode="contained-tonal" icon="cloud-download" loading={busy === 'download'} disabled={!!busy} onPress={handleRedownload} style={styles.btn}>
        Descarregar dados da nuvem
      </Button>
      <Button mode="outlined" icon="database-export" loading={busy === 'export'} disabled={!!busy} onPress={() => run('export', exportDataAsJson)} style={styles.btn}>
        Exportar backup (JSON)
      </Button>
      <Button mode="contained-tonal" icon="update" loading={busy === 'update'} disabled={!!busy} onPress={handleUpdate} style={[styles.btn, { marginBottom: 80 }]}>
        {Platform.OS === 'web' ? 'Reload app' : 'Check for App Updates'}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 16 },
  status: { textAlign: 'center', marginBottom: 4 },
  btn: { marginTop: 12 },
});
