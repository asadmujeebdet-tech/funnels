import { config } from "../config/env";
import { prisma } from "../config/prisma";
import { getAnalyticsClient } from "../integrations/google-analytics/client";
import { getPropertyTimeZone } from "../integrations/google-analytics/reports";
import { addDaysIso, isValidTimeZone, todayInTimeZone } from "../utils/dates";

const SYNC_WINDOW_DAYS = 90;

export async function runHistoricalSync(jobId: string): Promise<void> {
  const job = await prisma.syncJob.findUnique({
    where: { id: jobId },
    include: { app: true },
  });
  if (!job) {
    throw new Error(`Sync job ${jobId} was not found`);
  }
  if (!job.app.ga4PropertyId) {
    throw new Error("Set a GA4 property ID before synchronizing");
  }

  await prisma.syncJob.update({
    where: { id: jobId },
    data: { status: "running", startedAt: new Date(), error: null },
  });

  try {
    const client = await getAnalyticsClient(job.app.ownerProfileId);
    // GA4 resolves date ranges in the property's reporting time zone. Using the server's UTC date here would
    // miss (or half-include) the property's current day for any property not in UTC.
    const propertyTimeZone = await getPropertyTimeZone(client, job.app.ga4PropertyId);
    const timeZone = propertyTimeZone ?? (isValidTimeZone(config.SYNC_TIMEZONE) ? config.SYNC_TIMEZONE : "UTC");
    const end = todayInTimeZone(timeZone);
    const start = addDaysIso(end, 1 - SYNC_WINDOW_DAYS);
    const startDate = new Date(`${start}T00:00:00.000Z`);
    const facts: Array<{ appsId: string; date: Date; eventName: string; appVersion: string; activeUsers: number; eventCount: number }> = [];
    const dimensions = ["date", "eventName", "appVersion"];
    let expected: number | undefined;
    do {
      const [report] = await client.runReport({
        property: `properties/${job.app.ga4PropertyId}`,
        dateRanges: [{ startDate: start, endDate: end }],
        dimensions: dimensions.map(name => ({ name })),
        orderBys: dimensions.map(dimensionName => ({ dimension: { dimensionName } })),
        metrics: [{ name: "activeUsers" }, { name: "eventCount" }],
        limit: 25000,
        offset: facts.length,
      });
      const rows = report.rows ?? [];
      expected ??= report.rowCount ?? 0;
      if (!rows.length || report.rowCount !== expected || facts.length + rows.length > expected) {
        throw new Error("Empty or changing GA4 report. Previous history preserved. Retry sync.");
      }
      for (const row of rows) {
        const dateValue = row.dimensionValues?.[0]?.value;
        const eventName = row.dimensionValues?.[1]?.value;
        const activeUsers = Number(row.metricValues?.[0]?.value ?? NaN);
        const eventCount = Number(row.metricValues?.[1]?.value ?? NaN);
        if (!dateValue || !eventName || !/^\d{8}$/.test(dateValue) ||
            !Number.isSafeInteger(activeUsers) || !Number.isSafeInteger(eventCount)) {
          throw new Error("Invalid GA4 history row. Previous history preserved.");
        }
        const day = new Date(`${dateValue.slice(0, 4)}-${dateValue.slice(4, 6)}-${dateValue.slice(6, 8)}T00:00:00.000Z`);
        facts.push({ appsId: job.appsId, date: day, eventName,
          appVersion: row.dimensionValues?.[2]?.value || "(not set)", activeUsers, eventCount });
      }
    } while (facts.length < expected);

    await prisma.$transaction(async (transaction) => {
      await transaction.factGa4EventDaily.deleteMany({
        where: { appsId: job.appsId, date: { gte: startDate, lte: new Date(`${end}T00:00:00.000Z`) } },
      });
      for (let offset = 0; offset < facts.length; offset += 1000) {
        await transaction.factGa4EventDaily.createMany({ data: facts.slice(offset, offset + 1000) });
      }
      await transaction.syncJob.update({
        where: { id: jobId },
        data: { status: "completed", completedAt: new Date() },
      });
    }, { timeout: 30000 });
  } catch (error) {
    await prisma.syncJob.update({
      where: { id: jobId },
      data: {
        status: "failed",
        completedAt: new Date(),
        error: error instanceof Error ? error.message.slice(0, 1000) : "Unexpected synchronization failure",
      },
    });
    throw error;
  }
}
