// "Data & app" list on the Garage tab: sync status, re-download, Excel export, updates, sign out.
import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';
import { useStatus } from '@powersync/react';
import * as Updates from 'expo-updates';
import { Check, CloudOff, CloudDownload, FileSpreadsheet, RefreshCw, LogOut } from 'lucide-react-native';
import { pendingUploadCount, reconnect, redownloadFromServer } from '../lib/powersync/connection';
import { exportDataAsExcel } from '../lib/exportData';
import { showAlert } from '../lib/dialogs';
import { supabase } from '../lib/supabase';
import { colors, type } from '../theme';
import { s as ui } from './ui';

function Row({ icon, label, detail, onPress, busy, danger, last }: {
  icon: ReactNode; label: string; detail?: string; onPress?: () => void; busy?: boolean; danger?: boolean; last?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={busy || !onPress} accessibilityRole="button"
      style={({ pressed }) => [ui.row, !last && ui.rowDivider, pressed && { backgroundColor: colors.chip }]}>
      {busy ? <ActivityIndicator size="small" color={colors.muted} /> : icon}
      <Text style={[type.body, { flex: 1 }, danger && { color: colors.danger }]}>{label}</Text>
      {!!detail && <Text style={[type.small, { maxWidth: 180, textAlign: 'right' }]} numberOfLines={2}>{detail}</Text>}
    </Pressable>
  );
}

export function DataSettings() {
  const status = useStatus();
  const [pending, setPending] = useState(0);
  const [busy, setBusy] = useState<null | 'sync' | 'download' | 'export' | 'update'>(null);
  const flow = status.dataFlowStatus;
  const error = flow?.downloadError ?? flow?.uploadError;

  useEffect(() => {
    pendingUploadCount().then(setPending).catch(() => setPending(0));
  }, [status]);

  const run = async (kind: NonNullable<typeof busy>, fn: () => Promise<void>) => {
    setBusy(kind);
    try { await fn(); } catch (e: any) { showAlert('Error', e?.message || String(e)); } finally { setBusy(null); }
  };

  const syncDetail = status.connected
    ? (flow?.uploading ? 'Uploading…' : flow?.downloading ? 'Downloading…' : `Synced${status.lastSyncedAt ? ` ${status.lastSyncedAt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''}`)
    : status.connecting ? 'Connecting…' : 'Offline · tap to reconnect';
  const pendingText = pending > 0 ? ` · ${pending} to upload` : '';

  return (
    <View style={{ gap: 6 }}>
      <View style={ui.listCard}>
        <Row
          icon={status.connected ? <Check size={18} color={colors.ok} /> : <CloudOff size={18} color={colors.muted} />}
          label="Sync"
          detail={syncDetail + pendingText}
          busy={busy === 'sync'}
          onPress={status.connected ? undefined : () => run('sync', reconnect)}
        />
        <Row
          icon={<CloudDownload size={18} color={colors.muted} />}
          label="Download everything again"
          busy={busy === 'download'}
          onPress={() => showAlert('Download from the cloud', 'Replaces this device’s copy with everything stored in the cloud. Only needed if something looks missing.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Download', onPress: () => run('download', async () => { const r = await redownloadFromServer(); showAlert(r.ok ? 'Done' : 'Not now', r.message); }) },
          ])}
        />
        <Row icon={<FileSpreadsheet size={18} color={colors.muted} />} label="Export to Excel" busy={busy === 'export'} onPress={() => run('export', exportDataAsExcel)} />
        <Row
          icon={<RefreshCw size={18} color={colors.muted} />}
          label={Platform.OS === 'web' ? 'Reload app' : 'Check for updates'}
          busy={busy === 'update'}
          onPress={() => run('update', async () => {
            if (Platform.OS === 'web') { window.location.reload(); return; }
            const update = await Updates.checkForUpdateAsync();
            if (!update.isAvailable) { showAlert('Up to date', 'You are running the latest version.'); return; }
            await Updates.fetchUpdateAsync();
            showAlert('Update downloaded', 'The app will restart to apply it.', [{ text: 'OK', onPress: () => Updates.reloadAsync() }]);
          })}
        />
        <Row
          icon={<LogOut size={18} color={colors.danger} />}
          label="Sign out"
          danger
          last
          onPress={() => showAlert('Sign out', 'Your data stays on this device and in the cloud.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => supabase.auth.signOut() },
          ])}
        />
      </View>
      {!!error && !status.connected && (
        <Text selectable style={[type.small, { color: colors.danger, paddingHorizontal: 4 }]}>Sync error: {String(error.message ?? error).slice(0, 300)}</Text>
      )}
    </View>
  );
}
