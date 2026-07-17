/**
 * Date helpers for SQL `date` columns (C# DateOnly).
 *
 * The API exchanges these as bare `yyyy-MM-dd` strings with no timezone. Converting them through
 * UTC shifts the day backwards for anyone east of Greenwich — for a UTC+8 user, a Date at local
 * midnight on 2026-07-14 is 2026-07-13T16:00Z, so `toISOString()` yields the *previous day*.
 * Everything here therefore works in local components only.
 */

/** Serialize a Date to `yyyy-MM-dd` using LOCAL components. Never use toISOString() here. */
export function toIso(date: Date | null | undefined): string | null {
  if (!date) return null;

  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');

  return `${year}-${month}-${day}`;
}

/** Parse a `yyyy-MM-dd` string into a Date at LOCAL midnight. */
export function parseIso(value: string | null | undefined): Date | null {
  if (!value) return null;

  const [year, month, day] = value.split('T')[0].split('-').map(Number);
  if (!year || !month || !day) return null;

  return new Date(year, month - 1, day);
}

/** Add whole years, preserving month/day. Used for the ScheduleOff default. */
export function addYears(date: Date, years: number): Date {
  const result = new Date(date.getTime());
  result.setFullYear(result.getFullYear() + years);
  return result;
}

/** Add whole days. Used for the FeaturedPromoItem week navigator (±7) and day grid. */
export function addDays(date: Date, days: number): Date {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + days);
  return result;
}

/**
 * Monday of the week containing `date`, at LOCAL midnight. JS getDay() is 0=Sun..6=Sat, so Sunday
 * snaps back six days rather than forward one — the FeaturedPromoItem week runs Monday..Sunday.
 */
export function mondayOf(date: Date): Date {
  const day = date.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  return addDays(date, offset);
}
