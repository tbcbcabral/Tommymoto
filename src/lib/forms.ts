// Small helpers shared by the add/edit forms.

/** Today's date as YYYY-MM-DD in local time (toISOString would shift to UTC). */
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** True for a real calendar date written as YYYY-MM-DD. */
export const isValidISODate = (s: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
};

/** Keep digits and one decimal separator while typing; accepts "," as decimal. */
export const sanitizeDecimalInput = (t: string) => {
  const s = t.replace(/,/g, '.').replace(/[^0-9.]/g, '');
  const i = s.indexOf('.');
  return i === -1 ? s : s.slice(0, i + 1) + s.slice(i + 1).replace(/\./g, '');
};

export const sanitizeIntInput = (t: string) => t.replace(/\D/g, '');

export const parseDecimal = (s: string) => {
  const n = parseFloat(String(s).replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
};

/** Strips the type prefix from a log id passed as a route param. */
export const routeId = (param?: string | string[]) => (Array.isArray(param) ? param[0] : param) ?? '';
