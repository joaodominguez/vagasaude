/** Locale helpers for Nigeria (en-NG, Africa/Lagos, naira). */
export const LOCALE = "en-NG";
export const TIME_ZONE = "Africa/Lagos";
export const CURRENCY = "NGN";

const DATE_FMT = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "short", year: "numeric" });
const DATE_LONG_FMT = new Intl.DateTimeFormat(LOCALE, { timeZone: TIME_ZONE, day: "numeric", month: "long", year: "numeric" });
const NAIRA_FMT = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 });

/** "8 Dec 2026" from an ISO date/datetime (or Date). Returns "" if invalid. */
export function formatDate(value: string | number | Date | null | undefined): string {
  if (value == null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? "" : DATE_FMT.format(d);
}

/** "8 December 2026". */
export function formatDateLong(value: string | number | Date | null | undefined): string {
  if (value == null || value === "") return "";
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? "" : DATE_LONG_FMT.format(d);
}

/** "₦70,000" (never rounds amounts to thousands: figures come from official tables). */
export function formatNaira(amount: number): string {
  return `₦${NAIRA_FMT.format(Math.round(amount))}`;
}
