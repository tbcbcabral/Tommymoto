// Type declarations for the platform-specific `setup` module.
// Metro picks setup.native.ts or setup.web.ts at bundle time; TypeScript needs one
// shared declaration so imports of './powersync/setup' are typed instead of `any`.
export { powerSync, setupPowerSync } from './setup.native';
