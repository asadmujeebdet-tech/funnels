import { config } from "../config/env";
import { isRecentRange } from "../utils/dates";

/**
 * Cache lifetime for a GA4 report. Ranges that touch the last few days (still being processed and restated
 * by GA4) use the short GA4_RECENT_CACHE_TTL; settled historical ranges keep the regular GA4_CACHE_TTL.
 */
export function cacheTtlForRange(endDate: string, now: Date = new Date()): number {
  return isRecentRange(endDate, now) ? Math.min(config.GA4_CACHE_TTL, config.GA4_RECENT_CACHE_TTL) : config.GA4_CACHE_TTL;
}
