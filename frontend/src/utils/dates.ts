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
