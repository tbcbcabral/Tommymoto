// Platform-independent PowerSync lifecycle: connect while signed in, disconnect on sign-out,
// and an explicit "re-download everything" for recovery. The database itself is created in
// setup.native.ts / setup.web.ts.
import type { AbstractPowerSyncDatabase } from '@powersync/common';
import { supabase } from '../supabase';
import { createSupabaseConnector } from './SupabaseConnector';

const connector = createSupabaseConnector();
let db: AbstractPowerSyncDatabase | null = null;
let connecting: Promise<void> | null = null;

const connect = async () => {
  if (!db || db.connected || connecting) return connecting ?? undefined;
  connecting = db
    .connect(connector)
    .catch((e: any) => console.warn('PowerSync connect:', e?.message ?? e))
    .finally(() => { connecting = null; });
  return connecting;
};

/** Opens the local database (works offline) and keeps the sync connection in step with auth. */
export const startPowerSync = async (database: AbstractPowerSyncDatabase) => {
  db = database;
  try {
    await database.init();
  } catch (e) {
    console.error('Error opening local database:', e);
    return;
  }

  // getSession() reads the stored session, so this also works offline.
  supabase.auth.getSession()
    .then(({ data }) => { if (data?.session) connect(); })
    .catch(() => {});

  supabase.auth.onAuthStateChange((event, session) => {
    if (session) {
      connect();
    } else if (event === 'SIGNED_OUT') {
      // Stop syncing but keep local data, so the app still opens offline.
      database.disconnect();
    }
  });
};

/** Drops the current sync connection and opens a new one. */
export const reconnect = async () => {
  if (!db) return;
  await db.disconnect();
  await connect();
};

/** Number of local changes not yet uploaded to Supabase. */
export const pendingUploadCount = async () => {
  if (!db) return 0;
  const stats = await db.getUploadQueueStats();
  return stats.count;
};

/**
 * Throws away the local copy and downloads everything again from the server.
 * Refuses while local changes are still waiting to upload, so nothing is lost.
 */
export const redownloadFromServer = async (): Promise<{ ok: boolean; message: string }> => {
  if (!db) return { ok: false, message: 'Base de dados local não inicializada.' };
  const { data } = await supabase.auth.getSession();
  if (!data?.session) return { ok: false, message: 'Inicie sessão para descarregar os dados.' };

  const pending = await pendingUploadCount();
  if (pending > 0) {
    return { ok: false, message: `Ainda há ${pending} alterações por enviar. Ligue-se à internet e aguarde que sejam enviadas.` };
  }

  await db.disconnectAndClear();
  await connect();
  await db.waitForFirstSync();
  return { ok: true, message: 'Dados descarregados da nuvem.' };
};
