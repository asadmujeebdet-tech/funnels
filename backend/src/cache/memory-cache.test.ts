import assert from "node:assert/strict";
import test from "node:test";
import { MemoryCache } from "./memory-cache";

const realFetch = globalThis.fetch;
function withRedis(handler: (body: unknown[]) => Response | Promise<Response>) {
  process.env.UPSTASH_REDIS_REST_URL = "https://example.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN = "t";
  globalThis.fetch = (async (_url: unknown, init?: RequestInit) => handler(JSON.parse(String(init?.body)))) as typeof fetch;
}
function cleanup() {
  globalThis.fetch = realFetch;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
}

test("Redis miss ignores a stale local copy", async () => {
  const cache = new MemoryCache();
  withRedis((body) => Response.json({ result: body[0] === "SET" ? "OK" : null }));
  try {
    await cache.set("k", { a: 1 }, 60);
    assert.equal(await cache.get("k"), undefined);
  } finally { cleanup(); }
});

test("Redis hit is returned", async () => {
  const cache = new MemoryCache();
  withRedis(() => Response.json({ result: JSON.stringify({ a: 2 }) }));
  try { assert.deepEqual(await cache.get("k"), { a: 2 }); } finally { cleanup(); }
});

test("Redis outage falls back to local memory", async () => {
  const cache = new MemoryCache();
  withRedis(() => { throw new Error("network down"); });
  const warn = console.warn; console.warn = () => undefined;
  try {
    await cache.set("k", { a: 3 }, 60);
    assert.deepEqual(await cache.get("k"), { a: 3 });
  } finally { console.warn = warn; cleanup(); }
});

test("works with no Redis configured", async () => {
  const cache = new MemoryCache();
  await cache.set("k", 5, 60);
  assert.equal(await cache.get("k"), 5);
});
