import { z } from "zod";
import { Router } from "express";
import { buildJourney, EVENT_MODES, journeySteps } from "../analytics/journey";
import { aggregateCampaignReports } from "../analytics/campaign-aggregation";
import { prisma } from "../config/prisma";
import { requireAuth } from "../middleware/auth";
import { enforceGaQuota } from "../middleware/ga-quota";
import { dateRangeSchema } from "../schemas/app";
import { getAnalyticsClient } from "../integrations/google-analytics/client";
import {
  discoverEvents,
  getCampaignCosts,
  getEventPopulations,
  getSecondSessionUsers,
  getOverviewChoices,
  getOverviewMetrics,
  getPropertyTimeZone,
  validateProperty,
} from "../integrations/google-analytics/reports";
import { getOwnedApp, listApps } from "../services/apps";
import { runHistoricalSync } from "../services/sync";
import { memoryCache } from "../cache/memory-cache";

export const analyticsRouter = Router();
analyticsRouter.use(requireAuth, enforceGaQuota);

analyticsRouter.post("/apps/:appId/ga4/validate-property", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    const propertyId = String(req.body?.propertyId ?? "").trim();
    if (!/^\d+$/.test(propertyId)) {
      res.status(400).json({ error: "A numeric GA4 property ID is required" });
      return;
    }
    const client = await getAnalyticsClient(req.profileId!);
    await validateProperty(client, propertyId);
    const updated = await prisma.app.update({ where: { id: app.id }, data: { ga4PropertyId: propertyId } });
    res.json({ valid: true, app: updated });
  } catch (error) {
    next(error);
  }
});

analyticsRouter.get("/ga4/campaigns", async (req, res, next) => {
  try {
    const range = dateRangeSchema.parse(req.query);
    const apps = (await listApps(req.profileId!)).filter((app) => app.ga4PropertyId);
    if (!apps.length) {
      res.status(400).json({ error: "Add and validate a GA4 Property ID for at least one app before viewing campaigns." });
      return;
    }
    const client = await getAnalyticsClient(req.profileId!);
    const reports = await Promise.all(apps.map(async (app) => {
      const { campaigns, currency } = await getCampaignCosts(client, app.ga4PropertyId!, range.startDate, range.endDate);
      return { currency, campaigns };
    }));
    const aggregated = aggregateCampaignReports(reports);
    res.json({
      startDate: range.startDate,
      endDate: range.endDate,
      ...aggregated,
    });
  } catch (error) {
    next(error);
  }
});

analyticsRouter.post("/apps/:appId/ga4/refresh", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.ga4PropertyId) {
      res.status(400).json({ error: "Validate a GA4 property ID first" });
      return;
    }
    const propertyId = app.ga4PropertyId;
    for (const prefix of [
      `events:${propertyId}:`,
      `populations-v7:${propertyId}:`,
      `second-users:v1:${propertyId}:`,
      `funnel-v2:${propertyId}:`,
      `overview-metrics:v4:${propertyId}:`,
      `choices:v2:${propertyId}:`,
      `campaigns:${propertyId}:`,
    ]) await memoryCache.deletePrefix(prefix);
    res.json({ refreshed: true });
  } catch (error) {
    next(error);
  }
});

// The GA4 property's reporting time zone. The dashboard builds its default date range and "today" from it,
// because GA4 resolves dates in this zone rather than in the viewer's.
analyticsRouter.get("/apps/:appId/ga4/timezone", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.ga4PropertyId) {
      res.status(400).json({ error: "Validate a GA4 property ID first" });
      return;
    }
    res.set("Cache-Control", "no-store");
    const client = await getAnalyticsClient(req.profileId!);
    res.json({ timeZone: await getPropertyTimeZone(client, app.ga4PropertyId) });
  } catch (error) {
    next(error);
  }
});

analyticsRouter.get("/apps/:appId/ga4/events", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.ga4PropertyId) {
      res.status(400).json({ error: "Validate a GA4 property ID first" });
      return;
    }
    const range = dateRangeSchema.parse(req.query);
    const client = await getAnalyticsClient(req.profileId!);
    const events = await discoverEvents(client, app.ga4PropertyId, range.startDate, range.endDate, range.appVersion);
    res.json({ events });
  } catch (error) {
    next(error);
  }
});

analyticsRouter.get("/apps/:appId/ga4/campaigns", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.ga4PropertyId) {
      res.status(400).json({ error: "Validate a GA4 property ID first" });
      return;
    }
    const range = dateRangeSchema.parse(req.query);
    const client = await getAnalyticsClient(req.profileId!);
    const { campaigns, currency, trend } = await getCampaignCosts(client, app.ga4PropertyId, range.startDate, range.endDate);
    const availableCosts = campaigns
      .map((campaign) => campaign.cost)
      .filter((cost): cost is number => cost !== null);
    res.json({
      startDate: range.startDate,
      endDate: range.endDate,
      currency,
      totalCost: availableCosts.length === campaigns.length && availableCosts.length > 0
        ? availableCosts.reduce((sum, cost) => sum + cost, 0)
        : null,
      campaigns: campaigns.map(({ campaign, cost, impressions, clicks, ctr, cpc, trend: campaignTrend }) => ({
        campaign,
        cost,
        impressions,
        clicks,
        ctr,
        cpc,
        trend: campaignTrend,
      })),
      trend,
    });
  } catch (error) {
    next(error);
  }
});

const eventModeSchema = z.enum(EVENT_MODES).default("online");

function previousPeriod(startDate: string, endDate: string) {
  const toUtc = (value: string) => Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
  const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  const day = 86_400_000;
  const length = Math.round((toUtc(endDate) - toUtc(startDate)) / day) + 1;
  return { startDate: fromUtc(toUtc(startDate) - length * day), endDate: fromUtc(toUtc(startDate) - day) };
}

analyticsRouter.get("/apps/:appId/ga4/overview", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.ga4PropertyId) {
      res.status(400).json({ error: "Validate a GA4 property ID first" });
      return;
    }
    const range = dateRangeSchema.parse(req.query);
    const eventMode = eventModeSchema.parse(req.query.eventMode);
    res.set("Cache-Control", "no-store");
    const client = await getAnalyticsClient(req.profileId!);
    const features = await prisma.feature.findMany({
      where: { appsId: app.id },
      include: { events: { orderBy: { position: "asc" } } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    const journeys = features.map(({ id, name, events }) => ({ id, name, steps: journeySteps(events, eventMode) }));
    const fresh = req.query.fresh === "1";
    const freshness: Record<string, { fetchedAt: string; cacheHit: boolean }> = {};
    const track = (part: string) => ({
      fresh,
      onRead: (info: { fetchedAt: string; cacheHit: boolean }) => { freshness[part] = info; },
    });
    const [metrics, choices, populations, secondSessionUsers] = await Promise.all([
      getOverviewMetrics(client, app.ga4PropertyId, range.startDate, range.endDate, range.appVersion, range.country, track("metrics")),
      getOverviewChoices(client, app.ga4PropertyId, range.startDate, range.endDate, { fresh }),
      getEventPopulations(client, app.ga4PropertyId, journeys.flatMap(({ steps }) => steps),
        range.startDate, range.endDate, range.appVersion, range.country, track("events")),
      eventMode === "second"
        ? getSecondSessionUsers(client, app.ga4PropertyId, range.startDate, range.endDate,
            range.appVersion, range.country, track("secondSessionUsers")).catch(() => null)
        : undefined,
    ]);
    // Previous period of equal length, for KPI comparison. Fetched after the main batch to stay within GA4's
    // concurrent-request quota; a failure only removes the comparison indicators.
    const previousRange = previousPeriod(range.startDate, range.endDate);
    const previousMetrics = await getOverviewMetrics(client, app.ga4PropertyId, previousRange.startDate, previousRange.endDate, range.appVersion, range.country, { fresh }).catch(() => null);
    res.json({
      metrics,
      eventMode,
      previousMetrics,
      secondSessionUsers,
      freshness,
      appVersions: choices.appVersions,
      timeZone: choices.timeZone,
      funnels: journeys.map(({ id, name, steps }) => ({
        id,
        name,
        method: "independent",
        events: buildJourney(steps.map(({ eventName }) => eventName), populations)
          .map(({ position, ...event }) => ({ ...event, totalUsers: event.activeUsers })),
      })),
    });
  } catch (error) {
    next(error);
  }
});

analyticsRouter.get("/apps/:appId/features/:featureId/journey", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.ga4PropertyId) {
      res.status(400).json({ error: "Validate a GA4 property ID first" });
      return;
    }
    const range = dateRangeSchema.parse(req.query);
    const eventMode = eventModeSchema.parse(req.query.eventMode);
    const feature = await prisma.feature.findFirst({
      where: { id: req.params.featureId, appsId: app.id },
      include: { events: { orderBy: { position: "asc" } } },
    });
    if (!feature) {
      res.status(404).json({ error: "Feature not found" });
      return;
    }
    const client = await getAnalyticsClient(req.profileId!);
    const steps = journeySteps(feature.events, eventMode);
    const populations = await getEventPopulations(
      client,
      app.ga4PropertyId,
      steps,
      range.startDate,
      range.endDate,
      range.appVersion,
      range.country,
    );
    res.json({
      feature: { id: feature.id, name: feature.name },
      startDate: range.startDate,
      endDate: range.endDate,
      appVersion: range.appVersion ?? null,
      eventMode,
      comparisonType: "aggregated_event_populations",
      events: buildJourney(steps.map(({ eventName }) => eventName), populations)
        .map(point => ({ ...point, totalUsers: point.activeUsers })),
    });
  } catch (error) {
    next(error);
  }
});

analyticsRouter.post("/apps/:appId/sync", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.ga4PropertyId) {
      res.status(400).json({ error: "Validate a GA4 property ID first" });
      return;
    }
    const job = await prisma.syncJob.create({ data: { appsId: app.id } });
    await runHistoricalSync(job.id);
    res.json(await prisma.syncJob.findUniqueOrThrow({ where: { id: job.id } }));
  } catch (error) {
    next(error);
  }
});

analyticsRouter.get("/apps/:appId/sync", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    res.json(await prisma.syncJob.findMany({
      where: { appsId: app.id },
      orderBy: { createdAt: "desc" },
      take: 20,
    }));
  } catch (error) {
    next(error);
  }
});

analyticsRouter.get("/apps/:appId/reports", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    res.json(await prisma.savedReport.findMany({ where: { appsId: app.id }, orderBy: { updatedAt: "desc" } }));
  } catch (error) {
    next(error);
  }
});

analyticsRouter.post("/apps/:appId/reports", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    const name = String(req.body?.name ?? "").trim();
    if (!name || name.length > 120 || !req.body?.config || typeof req.body.config !== "object") {
      res.status(400).json({ error: "A report name and configuration object are required" });
      return;
    }
    const report = await prisma.savedReport.create({
      data: { appsId: app.id, name, config: req.body.config },
    });
    res.status(201).json(report);
  } catch (error) {
    next(error);
  }
});
