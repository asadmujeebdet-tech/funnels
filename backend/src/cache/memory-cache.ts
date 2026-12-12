type Entry<T> = { value: T; expiresAt: number };

/**
 * Shared Redis cache with a per-instance memory fallback.
 * Uses the Upstash REST API directly, so no Redis TCP connection or extra
 * runtime dependency is required (works with Vercel serverless functions).
 */
export class MemoryCache {
  private readonly entries = new Map<string, Entry<unknown>>();
  private redisWarningShown = false;

  private get redisUrl(): string | undefined {
    return process.env.UPSTASH_REDIS_REST_URL?.replace(/\/+$/, "");
  }

  private get redisToken(): string | undefined {
    return process.env.UPSTASH_REDIS_REST_TOKEN;
  }

  private get redisEnabled(): boolean {
    return Boolean(this.redisUrl && this.redisToken);
  }

  /** `ok` is false when Redis is unreachable, so callers can tell a miss (ok, null) from an outage. */
  private async command<T>(...args: Array<string | number>): Promise<{ ok: boolean; result: T | null }> {
    if (!this.redisEnabled) return { ok: false, result: null };
    try {
      const response = await fetch(this.redisUrl!, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.redisToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(2500),
      });
      if (!response.ok) throw new Error(`Upstash returned HTTP ${response.status}`);
      const payload = await response.json() as { result?: T; error?: string };
      if (payload.error) throw new Error(payload.error);
      return { ok: true, result: payload.result ?? null };
    } catch (error) {
      if (!this.redisWarningShown) {
        console.warn("Upstash Redis unavailable; using in-memory cache fallback.", error);
        this.redisWarningShown = true;
      }
      return { ok: false, result: null };
    }
  }

  async get<T>(key: string): Promise<T | undefined> {
    if (this.redisEnabled) {
      const { ok, result } = await this.command<string>("GET", key);
      if (ok) {
        // Redis is the shared source of truth: a miss here means "refetch", never "use this
        // instance's older local copy", otherwise a refresh on another instance would be ignored.
        if (result === null) return undefined;
        try {
          return JSON.parse(result) as T;
        } catch {
          return undefined; // malformed entry: rebuild from GA4
        }
      }
    }
    // Redis not configured or unreachable: per-instance memory fallback.
    return this.getMemory<T>(key);
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.setMemory(key, value, ttlSeconds);
    if (this.redisEnabled && ttlSeconds > 0) {
      await this.command("SET", key, JSON.stringify(value), "EX", ttlSeconds);
    }
  }

  async deletePrefix(prefix: string): Promise<void> {
    for (const key of this.entries.keys()) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
    if (!this.redisEnabled) return;

    let cursor = "0";
    do {
      const { ok, result } = await this.command<[string, string[]]>("SCAN", cursor, "MATCH", `${prefix}*`, "COUNT", 100);
      if (!ok || !result) return;
      cursor = result[0];
      const keys = result[1] ?? [];
      if (keys.length) await this.command("DEL", ...keys);
    } while (cursor !== "0");
  }

  private getMemory<T>(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry || entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  private setMemory<T>(key: string, value: T, ttlSeconds: number): void {
    this.entries.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }
}

export const memoryCache = new MemoryCache();
