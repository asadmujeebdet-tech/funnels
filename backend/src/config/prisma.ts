import { PrismaClient } from "@prisma/client";
import { config } from "./env";

// Vercel can run many instances. A session-mode connection pins one of the
// project's database slots even while an instance is waiting on GA4.
function vercelPoolerUrl(value: string | undefined): string | undefined {
  if (!value || process.env.VERCEL !== "1" || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  if (!["postgres:", "postgresql:"].includes(url.protocol)) return undefined;

  if (url.hostname.toLowerCase().endsWith(".pooler.supabase.com")
    && ["", "5432", "6543"].includes(url.port)) {
    url.port = "6543";
    url.searchParams.set("pgbouncer", "true");
    url.searchParams.set("connection_limit", "1");
  }
  // Direct PostgreSQL connections also need a conservative serverless default.
  if (!url.searchParams.has("connection_limit")) url.searchParams.set("connection_limit", "1");
  if (!url.searchParams.has("pool_timeout")) url.searchParams.set("pool_timeout", "20");
  return url.toString();
}

// Share one client across warm requests. The override is local to the runtime
// client so Prisma CLI and migration scripts keep their original connection.
const datasourceUrl = vercelPoolerUrl(config.DATABASE_URL);
export const prisma = new PrismaClient(datasourceUrl ? { datasourceUrl } : undefined);
