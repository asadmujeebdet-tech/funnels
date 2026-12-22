const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { PrismaClient } = require("@prisma/client");

const prisma = new PrismaClient();
const backendDir = path.resolve(__dirname, "..");
const baselineMigrations = [
  "20261126171500_init",
  "20261126230000_add_app_metadata",
];

function runPrisma(args) {
  // Prisma Migrate needs a direct or session-mode PostgreSQL connection.
  // DATABASE_URL may use Supabase's transaction pooler (port 6543), which
  // is suitable for the application client but can stall migration commands.
  execFileSync("npx", ["prisma", ...args], {
    cwd: backendDir,
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: process.env.DIRECT_URL },
  });
}

async function main() {
  if (!process.env.DIRECT_URL) {
    throw new Error(
      "DIRECT_URL is required for startup migrations. Set it to your Supabase session pooler (port 5432) or direct PostgreSQL connection string.",
    );
  }

  console.log("Checking the existing database schema...");
  const tables = await prisma.$queryRawUnsafe(
    "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'",
  );
  const tableNames = new Set(tables.map((row) => row.table_name));
  const baselineTables = [
    "apps",
    "profiles",
    "google_connections",
    "features",
    "feature_events",
    "fact_ga4_event_daily",
    "saved_reports",
    "sync_jobs",
    "api_logs",
  ];
  const hasApplicationSchema = baselineTables.every((name) => tableNames.has(name));

  if (tableNames.has("_prisma_migrations")) {
    const applied = await prisma.$queryRawUnsafe(
      'SELECT migration_name FROM public."_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL',
    );
    if (applied.length === 0 && hasApplicationSchema) {
      const appColumns = await prisma.$queryRawUnsafe(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'apps'",
      );
      const appColumnNames = new Set(appColumns.map((row) => row.column_name));
      const metadataColumns = ["package_name", "app_url", "app_icon_data", "app_icon_url"];
      if (!metadataColumns.every((name) => appColumnNames.has(name))) {
        throw new Error(
          "Existing Funnels tables were found, but app metadata columns are missing. Refusing to baseline an incomplete schema.",
        );
      }
      console.log("Existing Funnels schema detected. Baseline-marking the two migrations already represented in the database.");
      for (const migration of baselineMigrations) {
        runPrisma(["migrate", "resolve", "--applied", migration]);
      }
    } else if (applied.length === 0 && tableNames.size > 1) {
      throw new Error(
        "The public schema contains tables, but the complete Funnels baseline schema was not found. Refusing to mark migrations as applied.",
      );
    }
  } else if (hasApplicationSchema) {
    const appColumns = await prisma.$queryRawUnsafe(
      "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'apps'",
    );
    const appColumnNames = new Set(appColumns.map((row) => row.column_name));
    const metadataColumns = ["package_name", "app_url", "app_icon_data", "app_icon_url"];
    if (!metadataColumns.every((name) => appColumnNames.has(name))) {
      throw new Error(
        "Existing Funnels tables were found, but app metadata columns are missing. Refusing to baseline an incomplete schema.",
      );
    }
    console.log("Existing Funnels schema detected. Baseline-marking the two migrations already represented in the database.");
    for (const migration of baselineMigrations) {
      runPrisma(["migrate", "resolve", "--applied", migration]);
    }
  } else if (tableNames.size > 0) {
    throw new Error(
      "The public schema contains tables, but the existing Funnels baseline tables were not all found. Refusing to mark migrations as applied; configure a dedicated Prisma schema or reconcile the database first.",
    );
  }

  runPrisma(["migrate", "deploy"]);
}

main()
  .catch((error) => {
    console.error("Database migration startup failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
