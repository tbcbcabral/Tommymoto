import { PowerSyncBackendConnector, AbstractPowerSyncDatabase, UpdateType, CrudEntry } from '@powersync/common';
import { supabase } from '../supabase';

const POWERSYNC_URL = 'https://6a7deeca53f73afec8a95107.powersync.journeyapps.com';

// Postgres errors that will never succeed on retry: data exceptions (22xxx),
// constraint violations (23xxx) and RLS/permission denials (42501).
// Retrying those would block every later change in the queue, so they are dropped.
const FATAL_RESPONSE_CODES = [/^22...$/, /^23...$/, /^42501$/];

// SQLite stores booleans as 0/1; send real booleans to Postgres.
const BOOLEAN_COLUMNS: Record<string, string[]> = {
  vehicles: ['is_default', 'is_archived'],
  refueling_events: ['is_full_tank'],
};

const toServerRecord = (table: string, data: Record<string, any>) => {
  const out = { ...data };
  for (const col of BOOLEAN_COLUMNS[table] ?? []) {
    if (col in out && out[col] !== null) out[col] = Boolean(out[col]);
  }
  return out;
};

const applyOp = async (op: CrudEntry, userId: string | undefined) => {
  const table = supabase.from(op.table);
  switch (op.op) {
    case UpdateType.PUT: {
      const record = toServerRecord(op.table, { ...op.opData, id: op.id });
      // Vehicles created before sign-in have no owner yet; RLS needs one.
      if (op.table === 'vehicles' && !record.user_id && userId) record.user_id = userId;
      return table.upsert(record);
    }
    case UpdateType.PATCH:
      return table.update(toServerRecord(op.table, op.opData ?? {})).eq('id', op.id);
    case UpdateType.DELETE:
      return table.delete().eq('id', op.id);
  }
};

export const createSupabaseConnector = (): PowerSyncBackendConnector => ({
  fetchCredentials: async () => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error('No active Supabase session');
    return { endpoint: POWERSYNC_URL, token: session.access_token };
  },

  uploadData: async (database: AbstractPowerSyncDatabase) => {
    const transaction = await database.getNextCrudTransaction();
    if (!transaction) return;

    const { data: { session } } = await supabase.auth.getSession();
    let lastOp: CrudEntry | null = null;
    try {
      for (const op of transaction.crud) {
        lastOp = op;
        const result = await applyOp(op, session?.user?.id);
        if (result?.error) throw result.error;
      }
      await transaction.complete();
    } catch (e: any) {
      if (typeof e?.code === 'string' && FATAL_RESPONSE_CODES.some(r => r.test(e.code))) {
        console.error('Upload rejected by server, discarding change:', lastOp?.table, lastOp?.id, e.message);
        await transaction.complete();
      } else {
        // Network or temporary error: rethrow so PowerSync retries with back-off.
        throw e;
      }
    }
  },
});
