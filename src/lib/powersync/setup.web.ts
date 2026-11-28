import { PowerSyncDatabase } from '@powersync/web';
import { AppSchema } from './AppSchema';
import { startPowerSync } from './connection';
import { powerSyncLogger } from './logger';

// The worker is served from /public; on GitHub Pages the app lives under /Tommymoto.
const getWorkerPath = () => {
  const onPagesSubpath = typeof window !== 'undefined' && window.location.pathname.startsWith('/Tommymoto');
  return !__DEV__ && onPagesSubpath ? '/Tommymoto/@powersync/worker.js' : '/@powersync/worker.js';
};

export const powerSync = new PowerSyncDatabase({
  schema: AppSchema,
  database: {
    dbFilename: 'mototommy_v2.sqlite',
    worker: getWorkerPath(),
    // One tab = one sync connection; avoids the double-connect issues seen with shared workers.
    enableMultiTabs: false,
  },
  logger: powerSyncLogger,
});

export const setupPowerSync = () => startPowerSync(powerSync);
