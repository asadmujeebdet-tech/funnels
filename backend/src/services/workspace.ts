import { prisma } from "../config/prisma";
import { SHARED_PROFILE_ID } from "../middleware/auth";

// Cache initialization for the lifetime of each server process / Vercel instance.
// A rejected initialization is cleared so a later request can retry.
let initialization: Promise<void> | undefined;

export function ensureSharedWorkspace(): Promise<void> {
  if (!initialization) {
    initialization = (async () => {
      const sharedProfile = await prisma.profile.upsert({
        where: { id: SHARED_PROFILE_ID },
        create: {
          id: SHARED_PROFILE_ID,
          googleSub: SHARED_PROFILE_ID,
          email: "operations-workspace@open-deploy.local",
          name: "Operations Workspace",
        },
        update: {
          email: "operations-workspace@open-deploy.local",
          name: "Operations Workspace",
        },
      });

      await prisma.app.updateMany({
        where: { ownerProfileId: { not: sharedProfile.id } },
        data: { ownerProfileId: sharedProfile.id },
      });
    })().catch((error: unknown) => {
      initialization = undefined;
      throw error;
    });
  }

  return initialization;
}
