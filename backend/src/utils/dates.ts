/** Calendar arithmetic on YYYY-MM-DD strings. No time zone is involved, so it never shifts the day. */
export function addDaysIso(isoDate: string, days: number): string {
  const [year = 1970, month = 1, day = 1] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * The calendar date right now in an IANA time zone. GA4 resolves every date range, and "today" and
 * "yesterday", in the property's reporting time zone, so anything that builds a date window for a
 * property must use that zone and not the server's (usually UTC) or the browser's.
 */
export function todayInTimeZone(timeZone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find((item) => item.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/**
 * True when a range ends within the last few days. GA4 keeps processing and restating roughly the most
 * recent 24-48 hours, so those results go stale quickly and must not be cached for long. The window is
 * measured in UTC with a day of slack, which covers every property time zone (UTC-12 to UTC+14).
 */
export function isRecentRange(endDate: string, now: Date = new Date()): boolean {
  return endDate >= addDaysIso(now.toISOString().slice(0, 10), -3);
}
