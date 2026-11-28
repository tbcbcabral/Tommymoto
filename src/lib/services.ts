// The one list of service names, used by maintenance items and reminders, so a reminder
// for "Oil change" matches maintenance logged as "óleo" or "Oil change".
// supabase/migrations/20261128_types_and_service_names.sql applied the same mapping to stored data.
import { normalizeServiceType } from './utils';

/** Canonical name -> other spellings that mean the same service (old entries, Portuguese, longer forms). */
export const SERVICE_ALIASES: Record<string, string[]> = {
  'Air filter': ['filtro de ar'],
  'Battery': ['battery replacement', 'bateria'],
  'Brake fluid': ['brake fluid replacement', 'óleo dos travões', 'oleo dos travoes'],
  'Brake pads (both)': ['brake pads', 'pastilhas', 'pastilhas frente e trás'],
  'Brake pads (front)': ['brake pad change (front)', 'pastilhas frente'],
  'Brake pads (rear)': ['brake pad change (back)', 'brake pad change (rear)', 'pastilhas trás', 'pastilhas tras'],
  'CDI': ['cdi replacement'],
  'Chain lubrication': ['lubrificação corrente'],
  'Chain tension': ['chain tension adjustment'],
  'Clutch': ['embraiagem'],
  'Coolant': ['cooling liquid', 'anticongelante', 'líquido de refrigeração'],
  'Front tire': ['tire (front)', 'new front tire', 'pneu frente'],
  'General maintenance': ['revisão', 'revisao'],
  'Inner tube': ['air chamber', 'câmara de ar', 'camara de ar'],
  'Labor': ['labor cost', 'labour', 'man hours', 'mão de obra', 'mao de obra'],
  'Lights': ['headlight', 'lâmpada', 'lampada'],
  'Oil change': ['óleo', 'oleo', 'mudança de óleo', 'mudanca de oleo'],
  'Oil check': [],
  'Oil filter': ['oil filter change', 'filtro de óleo', 'filtro de oleo'],
  'Rear tire': ['tire (back)', 'tire (rear)', 'new back tire', 'new rear tire', 'pneu trás', 'pneu tras'],
  'Rectifier': ['rectifier replacement'],
  'Spark plugs': ['spark plugs replacement', 'velas'],
  'Steering bearings': ['steering head bearings replacement'],
  'Tire pressure': [],
  'Tires': ['new tires', 'pneus'],
  'Transmission kit': ['corrente', 'kit de transmissão', 'kit de transmissao', 'chain and sprockets'],
  'Valve clearance check': [],
};

export const DEFAULT_SERVICES = Object.keys(SERVICE_ALIASES);

const LOOKUP = new Map<string, string>();
for (const [canonical, aliases] of Object.entries(SERVICE_ALIASES)) {
  LOOKUP.set(canonical.toLowerCase(), canonical);
  for (const a of aliases) LOOKUP.set(a.toLowerCase(), canonical);
}

/** Canonical spelling of a service name; unknown names just get tidy capitalisation. */
export const canonicalServiceName = (raw: string) => {
  const key = raw.trim().replace(/\s+/g, ' ').toLowerCase();
  return LOOKUP.get(key) ?? normalizeServiceType(raw.trim().replace(/\s+/g, ' '));
};

export const sameService = (a: string, b: string) =>
  canonicalServiceName(a).toLowerCase() === canonicalServiceName(b).toLowerCase();

/** Defaults plus names already used in the database, canonicalised, unique and sorted. */
export const mergeServiceNames = (fromDb: string[]) =>
  Array.from(new Set([...DEFAULT_SERVICES, ...fromDb].filter(Boolean).map(canonicalServiceName)))
    .sort((a, b) => a.localeCompare(b));
