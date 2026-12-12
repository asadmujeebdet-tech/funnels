/**
 * GA4 allows only a few concurrent requests per property. Every Data API call goes through this
 * module-level limiter (shared by all requests handled by one instance) and is retried with a short
 * backoff when Google still answers RESOURCE_EXHAUSTED.
 */
const MAX_CONCURRENT = Math.max(1, Number(process.env.GA4_MAX_CONCURRENCY) || 3);
const MAX_RETRIES = 3;

let active = 0;
const waiting: Array<() => void> = [];

async function acquire(): Promise<void> {
  if (active < MAX_CONCURRENT) {
    active += 1;
    return;
  }
  // The releasing task hands its slot straight to us, so `active` stays unchanged.
  await new Promise<void>((resolve) => waiting.push(resolve));
}

function release(): void {
  const next = waiting.shift();
  if (next) next();
  else active -= 1;
}

export function isQuotaError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === 8 || (typeof message === "string" && /RESOURCE_EXHAUSTED|concurrent requests quota/i.test(message));
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function limitGa<T>(task: () => Promise<T>): Promise<T> {
  await acquire();
  try {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await task();
      } catch (error) {
        if (!isQuotaError(error) || attempt >= MAX_RETRIES) throw error;
        await sleep(350 * 2 ** attempt + Math.random() * 150);
      }
    }
  } finally {
    release();
  }
}

/** Routes the given methods of a GA client through the limiter. */
export function throttleClient<T extends object>(client: T, methods: string[]): T {
  const target = client as Record<string, unknown>;
  for (const method of methods) {
    const original = target[method];
    if (typeof original !== "function") continue;
    target[method] = (...args: unknown[]) => limitGa(() => (original as (...a: unknown[]) => Promise<unknown>).apply(client, args));
  }
  return client;
}
