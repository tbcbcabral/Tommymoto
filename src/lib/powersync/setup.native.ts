import { PowerSyncDatabase } from '@powersync/react-native';
import { AppSchema } from './AppSchema';
import { startPowerSync } from './connection';
import { powerSyncLogger } from './logger';

export const powerSync = new PowerSyncDatabase({
  schema: AppSchema,
  database: { dbFilename: 'mototommy_v2.sqlite' },
  logger: powerSyncLogger,
});

export const setupPowerSync = () => startPowerSync(powerSync);
