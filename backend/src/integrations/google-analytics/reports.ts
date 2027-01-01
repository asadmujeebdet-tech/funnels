import type { BetaAnalyticsDataClient, v1alpha } from "@google-analytics/data";
import { memoryCache } from "../../cache/memory-cache";
import { cacheTtlForRange } from "../../cache/ttl";
import { SECOND_SESSION_SUFFIX, type EventPopulation, type JourneyStep } from "../../analytics/journey";
import { isValidTimeZone } from "../../utils/dates";

const TIME_ZONE_CACHE_SECONDS = 86_400;

type RunReportRequest = Parameters<BetaAnalyticsDataClient["runReport"]>[0];

async function runReportWithDiagnostics(
  client: BetaAnalyticsDataClient,
  reportName: string,
  request: RunReportRequest,
) {
  try {
    return await client.runReport(request);
  } catch (error) {
    const apiError = error as { code?: number; message?: string; details?: string };
    console.error(`[GA4:${reportName}] runReport failed`, {
      property: request.property,
      dateRanges: request.dateRanges,
      dimensions: request.dimensions?.map(({ name }) => name) ?? [],
      metrics: request.metrics?.map(({ name }) => name) ?? [],
      hasDimensionFilter: Boolean(request.dimensionFilter),
      errorCode: apiError?.code,
      errorMessage: apiError?.message,
      errorDetails: apiError?.details,
    });
    throw error;
  }
}

/**
 * The property's GA4 reporting time zone (IANA name). GA4 interprets every date range in this zone, so
 * callers use it to decide what "today" and "yesterday" mean. Returns null if it can't be determined.
 */
export async function getPropertyTimeZone(client: BetaAnalyticsDataClient, propertyId: string): Promise<string | null> {
  const cacheKey = `property-timezone:${propertyId}`;
  const cached = await memoryCache.get<string>(cacheKey);
  if (cached) {
    return cached;
  }
  try {
    // Any report carries the time zone in its metadata; this one is the cheapest available.
    const [report] = await runReportWithDiagnostics(client, "property-time-zone", {
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate: "yesterday", endDate: "yesterday" }],
      metrics: [{ name: "activeUsers" }],
      limit: 1,
    });
    const timeZone = report.metadata?.timeZone;
    if (timeZone && isValidTimeZone(timeZone)) {
      await memoryCache.set(cacheKey, timeZone, TIME_ZONE_CACHE_SECONDS);
      return timeZone;
    }
  } catch (error) {
    console.warn(`Could not read the GA4 time zone for property ${propertyId}`, error);
  }
  return null;
}

function versionFilter(appVersion?: string) {
  return appVersion ? {
    filter: {
      fieldName: "appVersion",
      stringFilter: { matchType: "EXACT" as const, value: appVersion },
    },
  } : undefined;
}

function reportFilters(appVersion?: string, country?: string) {
  const expressions = [
    appVersion ? versionFilter(appVersion)?.filter : undefined,
    country ? {
      fieldName: "country",
      stringFilter: { matchType: "EXACT" as const, value: country },
    } : undefined,
  ].filter((filter): filter is NonNullable<typeof filter> => Boolean(filter));
  if (expressions.length === 0) {
    return undefined;
  }
  if (expressions.length === 1) {
    return { filter: expressions[0] };
  }
  return { andGroup: { expressions: expressions.map((filter) => ({ filter })) } };
}

function metricNumber(value: string | null | undefined): number | null {
  if (value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export async function discoverEvents(
  client: BetaAnalyticsDataClient,
  propertyId: string,
  startDate: string,
  endDate: string,
  appVersion?: string,
): Promise<string[]> {
  const cacheKey = `events:${propertyId}:${startDate}:${endDate}:${appVersion ?? ""}`;
  const cached = await memoryCache.get<string[]>(cacheKey);
  if (cached) {
    return cached;
  }

  const [report] = await runReportWithDiagnostics(client, "discover-events", {
    property: `properties/${propertyId}`,
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: "eventName" }],
    metrics: [{ name: "eventCount" }],
    dimensionFilter: versionFilter(appVersion),
    limit: 10000,
    orderBys: [{ dimension: { dimensionName: "eventName" } }],
  });
  const events = (report.rows ?? [])
    .map((row) => row.dimensionValues?.[0]?.value)
    .filter((name): name is string => Boolean(name));
  await memoryCache.set(cacheKey, events, cacheTtlForRange(endDate));
  return events;
}

type Snapshot<T> = { data: T; fetchedAt: string };
type ReadOptions = { fresh?: boolean; onRead?: (info: { fetchedAt: string; cacheHit: boolean }) => void };
const pending = new Map<string, Promise<Snapshot<unknown>>>();

async function readReport<T>(key: string, ttl: number, options: ReadOptions, fetchData: () => Promise<T>): Promise<T> {
  if (!options.fresh && ttl > 0) {
    const saved = await memoryCache.get<Snapshot<T>>(key);
    if (saved && Date.now() - Date.parse(saved.fetchedAt) < ttl * 1000) {
      options.onRead?.({ fetchedAt: saved.fetchedAt, cacheHit: true });
      return saved.data;
    }
  }
  let task = pending.get(key) as Promise<Snapshot<T>> | undefined;
  if (!task) {
    task = (async () => {
      const data = await fetchData();
      const snapshot = { data, fetchedAt: new Date().toISOString() };
      if (ttl > 0) await memoryCache.set(key, snapshot, ttl);
      return snapshot;
    })().finally(() => pending.delete(key));
    pending.set(key, task);
  }
  const result = await task;
  options.onRead?.({ fetchedAt: result.fetchedAt, cacheHit: false });
  return result.data;
}

// Ask GA4 for a single total across all tagged events, including events outside saved
// funnels. Adding per-event totals would double-count users who took several actions.
export async function getSecondSessionUsers(
  client: BetaAnalyticsDataClient,
  propertyId: string,
  startDate: string,
  endDate: string,
  appVersion?: string,
  country?: string,
  options: ReadOptions = {},
): Promise<number> {
  const key = `second-users:v1:${propertyId}:${JSON.stringify([startDate, endDate, appVersion, country])}`;
  return readReport(key, cacheTtlForRange(endDate), options, async () => {
    const filters = reportFilters(appVersion, country);
    const tagged = {
      filter: {
        fieldName: "eventName",
        stringFilter: { matchType: "ENDS_WITH" as const, value: SECOND_SESSION_SUFFIX, caseSensitive: false },
      },
    };
    const [report] = await runReportWithDiagnostics(client, "second-session-users", {
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      metrics: [{ name: "totalUsers" }],
      dimensionFilter: filters ? { andGroup: { expressions: [filters, tagged] } } : tagged,
    });
    return Number(report.rows?.[0]?.metricValues?.[0]?.value ?? 0);
  });
}

export async function getEventPopulations(
  client: BetaAnalyticsDataClient,
  propertyId: string,
  steps: JourneyStep[],
  startDate: string,
  endDate: string,
  appVersion?: string,
  country?: string,
  options: ReadOptions = {},
): Promise<Map<string, EventPopulation>> {
  const aliases = new Map(steps.map(({ eventName, alternateEventName, additionalAlternateEventNames }) => [
    eventName,
    [alternateEventName, ...(additionalAlternateEventNames ?? [])].filter((name): name is string => Boolean(name)),
  ]));
  if (!aliases.size) return new Map();
  const groups = [...aliases.keys()].sort().map((name) => {
    const alternates = aliases.get(name) ?? [];
    return [name, ...alternates];
  });
  const key = `populations-v8:${propertyId}:${JSON.stringify([groups, startDate, endDate, appVersion, country])}`;
  const result = await readReport(key, cacheTtlForRange(endDate), options, async () => {
    const filters = reportFilters(appVersion, country);
    function request(values: string[]) {
      const byName = { filter: { fieldName: "eventName", inListFilter: { values, caseSensitive: false } } };
      return {
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate, endDate }],
        metrics: [{ name: "totalUsers" }, { name: "eventCount" }],
        dimensionFilter: filters ? { andGroup: { expressions: [filters, byName] } } : byName,
      };
    }
    const [report] = await runReportWithDiagnostics(client, "event-populations", {
      ...request(groups.flat()),
      dimensions: [{ name: "eventName" }],
      limit: 10000,
    });
    const rows = report.rows ?? [];
    if ((report.rowCount ?? 0) > rows.length) throw new Error("Incomplete GA4 event report");
    const byName = new Map(rows.map(row => [row.dimensionValues?.[0]?.value?.toLowerCase(), row]));
    return Promise.all(groups.map(async (names): Promise<[string, EventPopulation]> => {
      const [primary, ...alternates] = names;
      const first = byName.get(primary.toLowerCase());
      const presentAlternates = alternates.filter(name => byName.has(name.toLowerCase()));
      const matchingRows = [first, ...presentAlternates.map(name => byName.get(name.toLowerCase()))]
        .filter((value): value is NonNullable<typeof value> => Boolean(value));
      let row = matchingRows[0];
      if (matchingRows.length > 1) {
        // A user can fire both aliases. Only mixed steps need a second, ungrouped GA4 report
        // to count that user once. This shares the normal request limiter and snapshot cache.
        const [combined] = await runReportWithDiagnostics(client, "offline-event-total", request(names));
        const combinedRow = combined.rows?.[0];
        if (!combinedRow) throw new Error("Missing GA4 total for offline event aliases");
        row = combinedRow;
      }
      return [primary, {
        eventName: first ? primary : presentAlternates[0] ?? primary,
        ...(matchingRows.length > 1 ? { alternateEventName: presentAlternates[0] } : {}),
        // Legacy journey consumers use activeUsers for the per-event Total users column.
        activeUsers: Number(row?.metricValues?.[0]?.value ?? 0),
        eventCount: Number(row?.metricValues?.[1]?.value ?? 0),
      }];
    }));
  });
  return new Map(result);
}

const MAX_FUNNEL_STEPS = 10;

/**
 * Sequential (closed) funnel, matching GA4 Explore > Funnel exploration: a user counts at a step
 * only after completing the previous steps in order. Returns active users per step in step order,
 * or null when the funnel can't be run (too many steps, API unavailable) so callers can fall back.
 */
export async function getFunnelUsers(
  client: v1alpha.AlphaAnalyticsDataClient,
  propertyId: string,
  eventNames: string[],
  startDate: string,
  endDate: string,
  appVersion?: string,
  country?: string,
): Promise<number[] | null> {
  if (eventNames.length === 0 || eventNames.length > MAX_FUNNEL_STEPS) {
    return null;
  }
  const cacheKey = `funnel-v2:${propertyId}:${eventNames.join(",")}:${startDate}:${endDate}:${appVersion ?? ""}:${country ?? ""}`;
  const cached = await memoryCache.get<number[]>(cacheKey);
  if (cached) {
    return cached;
  }
  try {
    const [report] = await client.runFunnelReport({
      property: `properties/${propertyId}`,
      dateRanges: [{ startDate, endDate }],
      funnel: {
        isOpenFunnel: false,
        steps: eventNames.map((eventName, index) => ({
          name: `${index + 1}. ${eventName}`,
          filterExpression: { funnelEventFilter: { eventName } },
        })),
      },
      dimensionFilter: reportFilters(appVersion, country),
    });
    const table = report.funnelTable;
    const usersIndex = Math.max(0, (table?.metricHeaders ?? []).findIndex((header) => header.name === "activeUsers"));
    const users = (table?.rows ?? []).map((row) => Number(row.metricValues?.[usersIndex]?.value ?? 0));
    if (users.length !== eventNames.length) {
      return null;
    }
    await memoryCache.set(cacheKey, users, cacheTtlForRange(endDate));
    return users;
  } catch (error) {
    console.error("GA4 funnel report failed; falling back to independent event populations", error);
    return null;
  }
}

export async function validateProperty(client: BetaAnalyticsDataClient, propertyId: string): Promise<void> {
  await client.getMetadata({ name: `properties/${propertyId}/metadata` });
}

export type CampaignCost = { campaign: string; cost: number };

export type CampaignTrend = {
  date: string;
  cost: number | null;
  clicks: number | null;
  impressions: number | null;
};

export type CampaignReportRow = {
  campaign: string;
  cost: number | null;
  impressions: number | null;
  clicks: number | null;
  ctr: number | null;
  cpc: number | null;
  trend: CampaignTrend[];
};

function ratio(numerator: number | null, denominator: number | null): number | null {
  return numerator === null || denominator === null || denominator === 0 ? null : numerator / denominator;
}

/** Google Ads metrics require the GA4 property to be linked to Google Ads. */
export async function getCampaignCosts(
  client: BetaAnalyticsDataClient,
  propertyId: string,
  startDate: string,
  endDate: string,
): Promise<{ campaigns: CampaignReportRow[]; currency: string | null; trend: CampaignTrend[] }> {
  const cacheKey = `campaigns:${propertyId}:${startDate}:${endDate}`;
  const cached = await memoryCache.get<{ campaigns: CampaignReportRow[]; currency: string | null; trend: CampaignTrend[] }>(cacheKey);
  if (cached) {
    return cached;
  }

  const metrics = [
    { name: "advertiserAdCost" },
    { name: "advertiserAdClicks" },
    { name: "advertiserAdImpressions" },
  ];
  const [report] = await runReportWithDiagnostics(client, "campaign-costs", {
    property: `properties/${propertyId}`,
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: "sessionGoogleAdsCampaignName" }],
    metrics,
    orderBys: [{ metric: { metricName: "advertiserAdCost" }, desc: true }],
    limit: 10000,
  });

  const campaignRows = (report.rows ?? []).filter((row) => {
    const name = row.dimensionValues?.[0]?.value;
    return Boolean(name && name !== "(not set)" && name !== "(organic)");
  });
  const campaignMap = new Map<string, CampaignReportRow>();
  for (const row of campaignRows) {
    const campaign = row.dimensionValues?.[0]?.value;
    if (!campaign) {
      continue;
    }
    const cost = metricNumber(row.metricValues?.[0]?.value);
    const clicks = metricNumber(row.metricValues?.[1]?.value);
    const impressions = metricNumber(row.metricValues?.[2]?.value);
    campaignMap.set(campaign, {
      campaign,
      cost,
      impressions,
      clicks,
      ctr: ratio(clicks, impressions),
      cpc: ratio(cost, clicks),
      trend: [],
    });
  }

  const [trendReport] = await runReportWithDiagnostics(client, "campaign-trend", {
    property: `properties/${propertyId}`,
    dateRanges: [{ startDate, endDate }],
    dimensions: [{ name: "sessionGoogleAdsCampaignName" }, { name: "date" }],
    metrics,
    orderBys: [{ dimension: { dimensionName: "date" } }],
    limit: 100000,
  });
  for (const row of trendReport.rows ?? []) {
    const campaign = row.dimensionValues?.[0]?.value;
    const rawDate = row.dimensionValues?.[1]?.value;
    const target = campaign ? campaignMap.get(campaign) : undefined;
    if (!target || !rawDate || !/^\d{8}$/.test(rawDate)) {
      continue;
    }
    target.trend.push({
      date: `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`,
      cost: metricNumber(row.metricValues?.[0]?.value),
      clicks: metricNumber(row.metricValues?.[1]?.value),
      impressions: metricNumber(row.metricValues?.[2]?.value),
    });
  }

  const campaigns = [...campaignMap.values()];
  const trendByDate = new Map<string, CampaignTrend>();
  for (const campaign of campaigns) {
    for (const point of campaign.trend) {
      const aggregate = trendByDate.get(point.date) ?? { date: point.date, cost: null, clicks: null, impressions: null };
      for (const metric of ["cost", "clicks", "impressions"] as const) {
        const value = point[metric];
        if (value !== null) {
          aggregate[metric] = (aggregate[metric] ?? 0) + value;
        }
      }
      trendByDate.set(point.date, aggregate);
    }
  }
  const result = {
    campaigns,
    currency: report.metadata?.currencyCode ?? null,
    trend: [...trendByDate.values()].sort((left, right) => left.date.localeCompare(right.date)),
  };
  await memoryCache.set(cacheKey, result, cacheTtlForRange(endDate));
  return result;
}

export type OverviewMetrics = {
  activeUsers: number | null;
  newUsers: number | null;
  crashAffectedUsers: number | null;
  engagementRate: number | null;
  userEngagementDuration: number | null;
  sessionsPerActiveUser: number | null;
  engagedSessionsPerActiveUser: number | null;
  averageEngagementTimePerSession: number | null;
};

export async function getOverviewMetrics(
  client: BetaAnalyticsDataClient,
  propertyId: string,
  startDate: string,
  endDate: string,
  appVersion?: string,
  country?: string,
  options: ReadOptions = {},
): Promise<OverviewMetrics> {
  const key = `overview-metrics:v4:${propertyId}:${JSON.stringify([startDate, endDate, appVersion, country])}`;
  return readReport(key, cacheTtlForRange(endDate), options, async () => {
    // Request only the source metrics required by the six Overview KPI cards.
    // Sessions per active user and engagement rate are intentionally not requested:
    // neither is displayed, and sessionsPerActiveUser is unsupported for some properties.
    const metricNames = [
      "activeUsers",
      "newUsers",
      "crashAffectedUsers",
      "userEngagementDuration",
      "engagedSessions",
      "sessions",
    ];
    const metrics: OverviewMetrics = {
      activeUsers: null,
      newUsers: null,
      crashAffectedUsers: null,
      engagementRate: null,
      userEngagementDuration: null,
      sessionsPerActiveUser: null,
      engagedSessionsPerActiveUser: null,
      averageEngagementTimePerSession: null,
    };
    const rawMetrics: Record<string, number | null> = {};
    try {
      const [report] = await runReportWithDiagnostics(client, "overview-metrics", {
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate, endDate }],
        metrics: metricNames.map((name) => ({ name })),
        dimensionFilter: reportFilters(appVersion, country),
      });
      metricNames.forEach((name, index) => {
        rawMetrics[name] = metricNumber(report.rows?.[0]?.metricValues?.[index]?.value);
      });
    } catch (error) {
      // Retry only invalid metric combinations, never quota or authentication failures.
      if ((error as { code?: number } | null)?.code !== 3) throw error;
      // A metric can be unsupported for a particular GA4 property or incompatible with
      // another metric. Retry one at a time so one unsupported metric doesn't blank the overview.
      for (const name of metricNames) {
        try {
          const [report] = await runReportWithDiagnostics(client, `overview-metric-${name}`, {
            property: `properties/${propertyId}`,
            dateRanges: [{ startDate, endDate }],
            metrics: [{ name }],
            dimensionFilter: reportFilters(appVersion, country),
          });
          rawMetrics[name] = metricNumber(report.rows?.[0]?.metricValues?.[0]?.value);
        } catch (metricError) {
          if ((metricError as { code?: number } | null)?.code !== 3) throw metricError;
          console.warn(`[GA4:overview] Skipping unsupported metric "${name}" for property ${propertyId}.`);
        }
      }
    }

    metrics.activeUsers = rawMetrics.activeUsers ?? null;
    metrics.newUsers = rawMetrics.newUsers ?? null;
    metrics.crashAffectedUsers = rawMetrics.crashAffectedUsers ?? null;
    metrics.userEngagementDuration = rawMetrics.userEngagementDuration ?? null;
    const activeUsers = metrics.activeUsers;
    const sessions = rawMetrics.sessions;
    const engagedSessions = rawMetrics.engagedSessions;
    metrics.engagedSessionsPerActiveUser =
      activeUsers !== null && activeUsers > 0 && engagedSessions !== null
        ? engagedSessions / activeUsers
        : null;
    metrics.averageEngagementTimePerSession =
      sessions !== null && sessions > 0 && metrics.userEngagementDuration !== null
        ? metrics.userEngagementDuration / sessions
        : null;

    return metrics;
  });
}

export async function getOverviewChoices(
  client: BetaAnalyticsDataClient,
  propertyId: string,
  startDate: string,
  endDate: string,
  options: ReadOptions = {},
): Promise<{ appVersions: string[]; timeZone: string | null }> {
  const key = `choices:v2:${propertyId}:${startDate}:${endDate}`;
  return readReport(key, cacheTtlForRange(endDate), options, async () => {
    const [versions] = await Promise.all([
      runReportWithDiagnostics(client, "app-version-choices", {
        property: `properties/${propertyId}`,
        dateRanges: [{ startDate, endDate }],
        dimensions: [{ name: "appVersion" }],
        metrics: [{ name: "activeUsers" }],
        limit: 10000,
      }).then(([report]) => report).catch(() => undefined),
    ]);
    return {
      appVersions: (versions?.rows ?? [])
        .map((row) => row.dimensionValues?.[0]?.value)
        .filter((value): value is string => Boolean(value)),
      timeZone: versions?.metadata?.timeZone ?? null,
    };
  });
}
