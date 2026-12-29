import assert from "node:assert/strict";
import test from "node:test";
import type { BetaAnalyticsDataClient } from "@google-analytics/data";
import { memoryCache } from "../cache/memory-cache";
import { getEventPopulations, getSecondSessionUsers } from "../integrations/google-analytics/reports";
import { buildJourney, journeySteps } from "./journey";

test("preserves event order and compares adjacent event populations", () => {
  const events = ["open", "submit", "complete"];
  const result = buildJourney(events, new Map([
    ["open", { eventName: "open", activeUsers: 100, eventCount: 150 }],
    ["submit", { eventName: "submit", activeUsers: 75, eventCount: 80 }],
    ["complete", { eventName: "complete", activeUsers: 90, eventCount: 95 }],
  ]));

  assert.deepEqual(result.map((event) => event.eventName), events);
  assert.equal(result[0].dropPercentage, null);
  assert.equal(result[1].dropPercentage, 25);
  assert.equal(result[2].dropPercentage, -20);
});

test("supports features with 50 or more events and nulls drops after a zero population", () => {
  const events = Array.from({ length: 60 }, (_, index) => `event_${index}`);
  const populations = new Map(events.map((eventName, index) => [
    eventName,
    { eventName, activeUsers: index === 0 ? 0 : 25, eventCount: 30 },
  ]));
  const result = buildJourney(events, populations);

  assert.equal(result.length, 60);
  assert.equal(result[0].dropPercentage, null);
  assert.equal(result[1].dropPercentage, null);
  assert.equal(result[59].position, 59);
});

test("offline names are resolved once per step without changing online or saved names", () => {
  const names = ["screen_view", "off_Open", "close_off", "off_screen_view", "screen_view_off", "screen_view_offline", "off_save", "save_offline", "turn_off_now"];
  const events = names.map(eventName => ({ eventName }));
  assert.deepEqual(journeySteps(events, "offline"), [
    { eventName: "screen_view_off", alternateEventName: "off_screen_view", additionalAlternateEventNames: ["screen_view_offline"] },
    { eventName: "Open_off", alternateEventName: "off_Open", additionalAlternateEventNames: ["Open_offline"] },
    { eventName: "close_off", alternateEventName: "off_close", additionalAlternateEventNames: ["close_offline"] },
    { eventName: "turn_off_now_off", alternateEventName: "off_turn_off_now", additionalAlternateEventNames: ["turn_off_now_offline"] },
  ]);
  assert.deepEqual(journeySteps(events, "online"), events);
  assert.deepEqual(events.map(event => event.eventName), names);
});

type Request = Parameters<BetaAnalyticsDataClient["runReport"]>[0];

function reportRow(name: string, users: number, count: number) {
  return {
    dimensionValues: [{ value: name }],
    metricValues: [{ value: String(users) }, { value: String(count) }],
  };
}

test("prefix-only and suffix-only steps share a lookup and keep the actual GA4 name", async (t) => {
  t.mock.method(memoryCache, "set", async () => {});
  const calls: Request[] = [];
  const client = {
    async runReport(request: Request) {
      calls.push(request);
      return [{ rows: [reportRow("save_off", 30, 42), reportRow("off_screen_view", 40, 80)] }];
    },
  } as unknown as BetaAnalyticsDataClient;
  const steps = journeySteps(["screen_view", "save", "missing"].map(eventName => ({ eventName })), "offline");
  const populations = await getEventPopulations(client, "123", [...steps, ...steps],
    "2026-01-01", "2026-01-07", undefined, undefined, { fresh: true });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].dimensionFilter?.filter?.inListFilter, {
    caseSensitive: false,
    values: ["missing_off", "off_missing", "missing_offline", "save_off", "off_save", "save_offline", "screen_view_off", "off_screen_view", "screen_view_offline"],
  });
  const points = buildJourney(steps.map(step => step.eventName), populations);
  assert.deepEqual(points.map(p => [p.eventName, p.activeUsers, p.eventCount, p.dropPercentage]), [
    ["off_screen_view", 40, 80, null], ["save_off", 30, 42, 25], ["missing_off", 0, 0, 100],
  ]);
});

test("mixed aliases use GA4 distinct users under the same filters, even across funnels", async (t) => {
  t.mock.method(memoryCache, "set", async () => {});
  const calls: Request[] = [];
  const client = {
    async runReport(request: Request) {
      calls.push(request);
      if (request.dimensions?.length) {
        return [{ rows: [reportRow("off_screen_view", 80, 120), reportRow("screen_view_off", 40, 50)] }];
      }
      // Twenty users logged the event under both names.
      return [{ rows: [{ metricValues: [{ value: "100" }, { value: "170" }] }] }];
    },
  } as unknown as BetaAnalyticsDataClient;
  const steps = journeySteps([{ eventName: "screen_view" }], "offline");
  const populations = await getEventPopulations(client, "123", [...steps, ...steps],
    "2026-01-01", "2026-01-07", "1.2", "Pakistan", { fresh: true });
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[1].dateRanges, calls[0].dateRanges);
  assert.deepEqual(calls[1].dimensionFilter, calls[0].dimensionFilter);
  assert.equal(calls[1].dimensions, undefined);
  assert.deepEqual(calls[1].metrics, [{ name: "totalUsers" }, { name: "eventCount" }]);
  assert.deepEqual(populations.get("screen_view_off"), {
    eventName: "screen_view_off", alternateEventName: "off_screen_view", activeUsers: 100, eventCount: 170,
  });
});

test("second sessions append _ss once, keep order and do not change saved steps", () => {
  const names = ["Open", "save_ss", "Open_ss", "SAVE", "open_ss_now", "finish_SS"];
  const events = names.map(eventName => ({ eventName }));
  assert.deepEqual(journeySteps(events, "second").map(step => step.eventName),
    ["Open_ss", "save_ss", "open_ss_now_ss", "finish_SS"]);
  assert.deepEqual(journeySteps(events, "online").map(step => step.eventName), names);
  assert.deepEqual(events.map(step => step.eventName), names);
});

test("second sessions query only tagged steps and count distinct users across all tagged events", async (t) => {
  t.mock.method(memoryCache, "set", async () => {});
  const calls: Request[] = [];
  const client = {
    async runReport(request: Request) {
      calls.push(request);
      return request.dimensions
        ? [{ rows: [reportRow("open_ss", 10, 15), reportRow("save_ss", 6, 8)] }]
        : [{ rows: [{ metricValues: [{ value: "12" }] }] }];
    },
  } as unknown as BetaAnalyticsDataClient;
  const steps = journeySteps(["Open", "save", "missing"].map(eventName => ({ eventName })), "second");
  const filters = ["2026-01-01", "2026-01-07", "1.2", "Pakistan", { fresh: true }] as const;
  const populations = await getEventPopulations(client, "123", steps, ...filters);
  const users = await getSecondSessionUsers(client, "123", ...filters);
  assert.equal(users, 12);
  assert.equal(calls.length, 2);
  const stepFilters = calls[0].dimensionFilter?.andGroup?.expressions;
  const totalFilters = calls[1].dimensionFilter?.andGroup?.expressions;
  assert.deepEqual(stepFilters?.[1]?.filter?.inListFilter?.values, ["Open_ss", "missing_ss", "save_ss"]);
  assert.deepEqual(totalFilters?.[0], stepFilters?.[0]);
  assert.deepEqual(totalFilters?.[1]?.filter, {
    fieldName: "eventName", stringFilter: { matchType: "ENDS_WITH", value: "_ss", caseSensitive: false },
  });
  assert.deepEqual(calls[1].dateRanges, calls[0].dateRanges);
  assert.equal(calls[1].dimensions, undefined);
  assert.deepEqual(calls[1].metrics, [{ name: "totalUsers" }]);
  const points = buildJourney(steps.map(step => step.eventName), populations);
  assert.deepEqual(points.map(p => [p.eventName, p.activeUsers, p.eventCount, p.dropPercentage]), [
    ["Open_ss", 10, 15, null], ["save_ss", 6, 8, 40], ["missing_ss", 0, 0, 100],
  ]);
});


test("online mode excludes all three explicitly configured offline naming conventions", () => {
  const names = [
    "step_5_screen_launch",
    "step_5_screen_launch_off",
    "off_step_5_continue_click",
    "step_5_5days_week_click_offline",
    "step_5_continue_click",
  ];
  assert.deepEqual(
    journeySteps(names.map(eventName => ({ eventName })), "online"),
    [
      { eventName: "step_5_screen_launch" },
      { eventName: "step_5_continue_click" },
    ],
  );
});
