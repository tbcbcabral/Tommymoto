import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useStatus } from '@powersync/react';
import * as Updates from 'expo-updates';
import { pendingUploadCount, reconnect, redownloadFromServer } from '../../lib/powersync/connection';
import { exportDataAsExcel } from '../../lib/exportData';
import { showAlert } from '../../lib/dialogs';

const notify = (title: string, message: string) => showAlert(title, message);
const confirm = (title: string, message: string, onOk: () => void) =>
  showAlert(title, message, [{ text: 'Cancelar', style: 'cancel' }, { text: 'Continuar', onPress: onOk }]);

function SyncStatusLine() {
  const theme = useTheme();
  const status = useStatus();
  const [pending, setPending] = useState<number | null>(null);
  const flow = status.dataFlowStatus;
  const error = flow?.downloadError ?? flow?.uploadError;

  // Pending upload count, refreshed whenever the status changes.
  useEffect(() => {
    pendingUploadCount().then(setPending).catch(() => setPending(null));
  }, [status]);

  let icon = '📴';
  let text = 'Not connected: changes are saved on this device and upload when connected.';
  let color = theme.colors.onSurfaceVariant;
  if (status.connected) {
    icon = '☁️';
    color = theme.colors.primary;
    text = flow?.uploading ? 'Uploading changes…' : flow?.downloading ? 'Downloading…'
      : `Synced${status.lastSyncedAt ? ` · ${status.lastSyncedAt.toLocaleString()}` : ''}`;
  } else if (status.connecting) {
    icon = '🔄';
    text = 'Connecting to sync server…';
  }

  return (
    <View style={styles.statusBox}>
      <Text variant="bodySmall" style={[styles.status, { color }]}>{icon} {text}</Text>
      {!!pending && <Text variant="bodySmall" style={styles.status}>{pending} change(s) waiting to upload</Text>}
      {!!error && !status.connected && (
        <Text variant="bodySmall" selectable style={[styles.status, { color: theme.colors.error }]}>
          Sync error: {String(error.message ?? error).slice(0, 300)}
        </Text>
      )}
      {!status.connected && (
        <Button compact icon="refresh" onPress={() => reconnect()}>Reconnect</Button>
      )}
    </View>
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
      <Button mode="outlined" icon="microsoft-excel" loading={busy === 'export'} disabled={!!busy} onPress={() => run('export', exportDataAsExcel)} style={styles.btn}>
        Exportar para Excel
      </Button>
      <Button mode="contained-tonal" icon="update" loading={busy === 'update'} disabled={!!busy} onPress={handleUpdate} style={[styles.btn, { marginBottom: 80 }]}>
        {Platform.OS === 'web' ? 'Reload app' : 'Check for App Updates'}
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: 16 },
  statusBox: { alignItems: 'center', marginBottom: 4 },
  status: { textAlign: 'center', marginBottom: 2 },
  btn: { marginTop: 12 },
});
