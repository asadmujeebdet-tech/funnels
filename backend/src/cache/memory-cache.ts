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

  private async command<T>(...args: Array<string | number>): Promise<T | null> {
    if (!this.redisEnabled) return null;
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
      return payload.result ?? null;
    } catch (error) {
      if (!this.redisWarningShown) {
        console.warn("Upstash Redis unavailable; using in-memory cache fallback.", error);
        this.redisWarningShown = true;
      }
      return null;
    }
  }

  async get<T>(key: string): Promise<T | undefined> {
    if (this.redisEnabled) {
      const result = await this.command<string>("GET", key);
      if (result !== null) {
        try {
          const value = JSON.parse(result) as T;
          this.setMemory(key, value, 900);
          return value;
        } catch {
          // Ignore malformed/stale cache entries and rebuild from GA4.
        }
      }
    }
    return this.getMemory<T>(key);
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    this.setMemory(key, value, ttlSeconds);
    if (this.redisEnabled && ttlSeconds > 0) {
      await this.command("SET", key, JSON.stringify(value), "EX", ttlSeconds);
    }
  }

  async deletePrefix(prefix: string): Promise<void> {
    for ( (const key of this.entries.keys())) {
      if (key.startsWith(prefix)) this.entries.delete(key);
    }
    if (!this.redisEnabled) return;

    let cursor = "0";
    do {
      const result = await this.command<[string, string[]]>("SCAN", cursor, "MATCH", `${prefix}*`, "COUNT", 100);
      if (!result) return;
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
