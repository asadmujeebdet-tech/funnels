import assert from "node:assert/strict";
import test from "node:test";
import { limitGa, isQuotaError } from "./limiter";

test("never runs more than 3 tasks at once", async () => {
  let running = 0;
  let peak = 0;
  await Promise.all(Array.from({ length: 12 }, () => limitGa(async () => {
    running += 1; peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 15));
    running -= 1;
  })));
  assert.equal(peak, 3);
});

test("retries quota errors and then succeeds", async () => {
  let calls = 0;
  const result = await limitGa(async () => {
    calls += 1;
    if (calls < 3) throw Object.assign(new Error("8 RESOURCE_EXHAUSTED"), { code: 8 });
    return "ok";
  });
  assert.equal(result, "ok");
  assert.equal(calls, 3);
});

test("does not retry other errors", async () => {
  let calls = 0;
  await assert.rejects(limitGa(async () => { calls += 1; throw new Error("boom"); }), /boom/);
  assert.equal(calls, 1);
  assert.equal(isQuotaError(new Error("boom")), false);
});
