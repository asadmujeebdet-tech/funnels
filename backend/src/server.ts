import { app } from "./app";
import { config } from "./config/env";
import { prisma } from "./config/prisma";
import { ensureSharedWorkspace } from "./services/workspace";
import { startScheduler } from "./workers/scheduler";

async function start(): Promise<void> {
  await ensureSharedWorkspace();

  const server = app.listen(config.PORT, () => {
    console.log(`API listening at ${config.BACKEND_URL}`);
  });

  startScheduler();

  function shutdown(): void {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  }

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch((error: unknown) => {
  console.error("Could not initialize the shared workspace", error);
  process.exit(1);
});
