import assert from "node:assert/strict";
import test from "node:test";
import { cacheTtlForRange } from "../cache/ttl";
import { config } from "../config/env";
import { addDaysIso, isRecentRange, isValidTimeZone, todayInTimeZone } from "./dates";

test("addDaysIso does calendar arithmetic across month and year boundaries", () => {
  assert.equal(addDaysIso("2026-12-15", -1), "2026-12-14");
  assert.equal(addDaysIso("2026-12-31", 1), "2027-01-01");
  assert.equal(addDaysIso("2026-03-01", -1), "2026-02-28");
  assert.equal(addDaysIso("2028-03-01", -1), "2028-02-29");
});

test("todayInTimeZone resolves the property's calendar day, not the server's", () => {
  // 21:30 UTC on 15 Dec is already 16 Dec in Karachi (+5) and Tokyo (+9), but still 15 Dec in Los Angeles (-8).
  const now = new Date("2026-12-15T21:30:00Z");
  assert.equal(todayInTimeZone("UTC", now), "2026-12-15");
  assert.equal(todayInTimeZone("Asia/Karachi", now), "2026-12-16");
  assert.equal(todayInTimeZone("Asia/Tokyo", now), "2026-12-16");
  assert.equal(todayInTimeZone("America/Los_Angeles", now), "2026-12-15");
});

test("a property's 'yesterday' differs from UTC's near midnight", () => {
  const now = new Date("2026-12-15T21:30:00Z");
  const yesterdayFor = (timeZone: string) => addDaysIso(todayInTimeZone(timeZone, now), -1);
  assert.equal(yesterdayFor("UTC"), "2026-12-14");
  assert.equal(yesterdayFor("Asia/Karachi"), "2026-12-15");
});

test("isValidTimeZone accepts IANA names and rejects junk", () => {
  assert.equal(isValidTimeZone("Asia/Karachi"), true);
  assert.equal(isValidTimeZone("Not/AZone"), false);
});

test("isRecentRange flags ranges ending in the last few days", () => {
  const now = new Date("2026-12-15T10:00:00Z");
  assert.equal(isRecentRange("2026-12-15", now), true);
  assert.equal(isRecentRange("2026-12-14", now), true);
  assert.equal(isRecentRange("2026-12-12", now), true);
  assert.equal(isRecentRange("2026-12-11", now), false);
  assert.equal(isRecentRange("2026-11-01", now), false);
});

test("recent ranges use the short cache lifetime and settled ranges the regular one", () => {
  const now = new Date("2026-12-15T10:00:00Z");
  assert.equal(cacheTtlForRange("2026-12-14", now), Math.min(config.GA4_CACHE_TTL, config.GA4_RECENT_CACHE_TTL));
  assert.equal(cacheTtlForRange("2026-11-01", now), config.GA4_CACHE_TTL);
});
