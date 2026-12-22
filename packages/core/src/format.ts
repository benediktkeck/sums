const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const num2 = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pct = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });

/** `1.234,56 €` */
export function formatEur(n: number): string {
  // Avoid "-0,00 €" for tiny negative rounding noise.
  return eur.format(Math.abs(n) < 0.005 ? 0 : n);
}

/** `1.234,56` (no currency sign), for inputs. */
export function formatAmount(n: number): string {
  return num2.format(Math.abs(n) < 0.005 ? 0 : n);
}

export function formatNumber(n: number, maxFractionDigits = 2): string {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: maxFractionDigits }).format(n);
}

export function formatPercent(part: number, total: number): string {
  if (total <= 0) return "0 %";
  return `${pct.format((part / total) * 100)} %`;
}

/** Signed delta, e.g. `+12,00 €` / `−5,00 €` (typographic minus). */
export function formatDelta(n: number): string {
  if (Math.abs(n) < 0.005) return "±0,00 €";
  const s = eur.format(Math.abs(n));
  return n > 0 ? `+${s}` : `−${s}`;
}

/**
 * Parses German-formatted user input: `1.234,56`, `1234,56`, `1234.56`, `55 €`.
 * Returns null when the input is not a number.
 */
export function parseAmount(input: string): number | null {
  let s = input.replace(/[€\s ]/g, "").replace(/−/g, "-");
  if (s === "" || s === "-") return null;
  const hasComma = s.includes(",");
  if (hasComma) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^-?\d*\.?\d*$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/**
 * A calendar day (`YYYY-MM-DD`) as `30.11.2026`; with `short`, the year is
 * left out when it is the same as in `short` (e.g. today).
 */
export function formatDate(date: string, short?: string): string {
  const [y, m, d] = date.split("-");
  return short?.slice(0, 4) === y ? `${d}.${m}.` : `${d}.${m}.${y}`;
}

/**
 * Parses a typed German date: `1.3.2027`, `01.03.27`, `1/3/2027`, `01032027` or `2027-03-01`.
 * Without a year (`1.3.`) it is the next such day from `today` on. Returns null for anything
 * that is not an existing calendar day.
 */
export function parseDate(input: string, today: string): string | null {
  const s = input.trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const german = /^(\d{1,2})[./\-\s]+(\d{1,2})(?:[./\-\s]+(\d{4}|\d{2})?)?$/.exec(s) ?? /^(\d{2})(\d{2})(\d{4}|\d{2})?$/.exec(s);
  if (!iso && !german) return null;
  const [d, m, y] = iso ? [iso[3], iso[2], iso[1]] : german!.slice(1);
  const on = (year: number): string | null => {
    const date = new Date(Date.UTC(year, Number(m) - 1, Number(d)));
    const exists = year >= 1900 && date.getUTCMonth() === Number(m) - 1 && date.getUTCDate() === Number(d);
    return exists ? date.toISOString().slice(0, 10) : null;
  };
  if (y) return on(y.length === 2 ? 2000 + Number(y) : Number(y));
  const year = Number(today.slice(0, 4));
  // Up to eight years ahead for 29.02.
  for (let i = 0; i <= 8; i++) {
    const date = on(year + i);
    if (date && date >= today) return date;
  }
  return null;
}

/** "heute", "morgen", "in 5 Tagen" */
export function formatDaysAhead(days: number): string {
  if (days === 0) return "heute";
  if (days === 1) return "morgen";
  return `in ${days} Tagen`;
}
