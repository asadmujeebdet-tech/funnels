function localIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** First day of the current local calendar month. */
export function startOfCurrentMonth(): string {
  const date = new Date();
  date.setDate(1);
  return localIso(date);
}

/** Local calendar date N days ago (not UTC, which shifts the day for users east of GMT). */
export function daysAgo(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return localIso(date);
}

export function today(): string {
  return localIso(new Date());
}

/** Calendar arithmetic on YYYY-MM-DD strings. No time zone is involved, so it never shifts the day. */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! + days)).toISOString().slice(0, 10);
}

/**
 * Today's calendar date in an IANA time zone (e.g. the GA4 property's reporting time zone).
 * GA4 resolves every date and "yesterday" in the property's time zone, not the viewer's, so ranges
 * must be built from this date to line up with GA4. Falls back to the browser's local date.
 */
export function todayIn(timeZone?: string | null, now: Date = new Date()): string {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
      const part = (type: string) => parts.find((item) => item.type === type)?.value;
      const year = part("year");
      const month = part("month");
      const day = part("day");
      if (year && month && day) return `${year}-${month}-${day}`;
    } catch {
      // Unknown or unsupported time zone: fall through to the local date.
    }
  }
  return localIso(now);
}

export function messageFrom(error: unknown): string {
  const asMessage = (value: unknown): string | null => {
    if (typeof value === "string" && value.trim()) return value;
    if (typeof value === "object" && value !== null && "message" in value) {
      const message = (value as { message?: unknown }).message;
      if (typeof message === "string" && message.trim()) return message;
    }
    return null;
  };

  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { error?: unknown; message?: unknown } } }).response;
    const apiMessage = asMessage(response?.data?.error) ?? asMessage(response?.data?.message);
    if (apiMessage) return apiMessage;
  }

  return error instanceof Error ? error.message : asMessage(error) ?? "Something went wrong";
}
