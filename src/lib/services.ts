// Service names used for maintenance items and reminders. One list, so a reminder for
// "Oil change" matches maintenance logged as "Oil change".
import { normalizeServiceType } from './utils';

export const DEFAULT_SERVICES = [
  'Oil change', 'Oil filter change', 'Air filter', 'Battery replacement',
  'Brake pad change (front)', 'Brake pad change (back)', 'Brake fluid replacement',
  'Air chamber', 'CDI replacement', 'Chain lubrication', 'Chain tension adjustment',
  'Clutch', 'Cooling liquid', 'Transmission kit', 'Labor', 'Headlight',
  'Tire (front)', 'Tire (back)', 'Tire pressure', 'Rectifier replacement',
  'Steering head bearings replacement', 'Spark plugs replacement', 'Valve clearance check',
];

// Older entries were typed in Portuguese; map them onto the English names.
const TRANSLATIONS: Record<string, string> = {
  'óleo': 'Oil change', 'oleo': 'Oil change', 'mudança de óleo': 'Oil change',
  'filtro de óleo': 'Oil filter change', 'filtro de oleo': 'Oil filter change',
  'bateria': 'Battery replacement', 'pastilhas': 'Brake pad change (front)',
  'pastilhas frente': 'Brake pad change (front)', 'pastilhas trás': 'Brake pad change (back)',
  'corrente': 'Transmission kit', 'kit de transmissão': 'Transmission kit',
  'mão de obra': 'Labor', 'mao de obra': 'Labor',
  'pneu frente': 'Tire (front)', 'pneu trás': 'Tire (back)', 'velas': 'Spark plugs replacement',
};

export const canonicalServiceName = (raw: string) => {
  const key = raw.toLowerCase().trim();
  return TRANSLATIONS[key] ?? normalizeServiceType(raw);
};

export const sameService = (a: string, b: string) =>
  canonicalServiceName(a).toLowerCase() === canonicalServiceName(b).toLowerCase();

/** Defaults plus names already used in the database, canonicalised, unique and sorted. */
export const mergeServiceNames = (fromDb: string[]) =>
  Array.from(new Set([...DEFAULT_SERVICES, ...fromDb].filter(Boolean).map(canonicalServiceName)))
    .sort((a, b) => a.localeCompare(b));
