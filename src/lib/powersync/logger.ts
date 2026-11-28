// Only surface PowerSync warnings and errors; its info logs are very chatty.
export const powerSyncLogger = {
  log: (event: any) => {
    const isWarnOrErr = typeof event.level === 'number' ? event.level >= 40 : event.level === 'warn' || event.level === 'error';
    if (isWarnOrErr) console.warn(`PS [${event.level}]: ${event.message}`, event.error || '');
  },
};
