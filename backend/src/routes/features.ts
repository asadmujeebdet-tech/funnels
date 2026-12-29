import { Router } from "express";
import { prisma } from "../config/prisma";
import { requireAuth } from "../middleware/auth";
import { createFeatureSchema, updateFeatureSchema } from "../schemas/app";
import { getOwnedApp } from "../services/apps";

export const featuresRouter = Router();
featuresRouter.use(requireAuth);

// One query for the workspace plus one batched relation load for all steps.
featuresRouter.get("/features", async (req, res, next) => {
  try {
    if (!req.profileId) {
      res.sendStatus(401);
      return;
    }
    const features = await prisma.feature.findMany({
      where: { app: { ownerProfileId: req.profileId } },
      include: { events: { orderBy: { position: "asc" } } },
      orderBy: [{ appsId: "asc" }, { sortOrder: "asc" }, { createdAt: "asc" }],
    });
    res.set("Cache-Control", "no-store").json(features);
  } catch (error) {
    next(error);
  }
});

featuresRouter.get("/apps/:appId/features", async (req, res, next) => {
  try {
    await getOwnedApp(req.params.appId, req.profileId!);
    const features = await prisma.feature.findMany({
      where: { appsId: req.params.appId },
      include: { events: { orderBy: { position: "asc" } } },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    res.json(features);
  } catch (error) {
    next(error);
  }
});

featuresRouter.post("/apps/:appId/features", async (req, res, next) => {
  try {
    await getOwnedApp(req.params.appId, req.profileId!);
    const data = createFeatureSchema.parse(req.body);
    const lastFeature = await prisma.feature.findFirst({
      where: { appsId: req.params.appId },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const feature = await prisma.feature.create({
      data: {
        appsId: req.params.appId,
        name: data.name,
        sortOrder: (lastFeature?.sortOrder ?? -1) + 1,
        events: { create: data.events.map((eventName, position) => ({ eventName, position })) },
      },
      include: { events: { orderBy: { position: "asc" } } },
    });
    res.status(201).json(feature);
  } catch (error) {
    // Rely on the database uniqueness constraint, including concurrent submissions.
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") {
      const target = "meta" in error && error.meta && typeof error.meta === "object" && "target" in error.meta
        ? error.meta.target
        : undefined;
      const targetText = Array.isArray(target) ? target.join("_") : String(target ?? "");
      if (targetText.includes("apps_id") && targetText.includes("name")) {
        res.status(409).json({ error: "A funnel with this name already exists for this application. Choose a different name or edit the saved funnel." });
        return;
      }
    }
    next(error);
  }
});

featuresRouter.put("/apps/:appId/features/order", async (req, res, next) => {
  try {
    await getOwnedApp(req.params.appId, req.profileId!);
    const featureIds = req.body?.featureIds;
    if (!Array.isArray(featureIds) || featureIds.some((id: unknown) => typeof id !== "string") || new Set(featureIds).size !== featureIds.length) {
      res.status(400).json({ error: "Provide a unique ordered list of funnel IDs." });
      return;
    }
    const existing = await prisma.feature.findMany({
      where: { appsId: req.params.appId },
      select: { id: true },
    });
    if (existing.length !== featureIds.length || existing.some((feature) => !featureIds.includes(feature.id))) {
      res.status(400).json({ error: "The order must include every funnel for this application." });
      return;
    }
    await prisma.$transaction(featureIds.map((id: string, sortOrder: number) =>
      prisma.feature.update({ where: { id }, data: { sortOrder } }),
    ));
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

featuresRouter.put("/features/:featureId/events", async (req, res, next) => {
  try {
    const feature = await prisma.feature.findFirst({
      where: { id: req.params.featureId, app: { ownerProfileId: req.profileId } },
    });
    if (!feature) {
      res.status(404).json({ error: "Feature not found" });
      return;
    }
    const { events } = createFeatureSchema.pick({ events: true }).parse(req.body);
    await prisma.$transaction([
      prisma.featureEvent.deleteMany({ where: { featureId: feature.id } }),
      prisma.featureEvent.createMany({
        data: events.map((eventName, position) => ({ featureId: feature.id, eventName, position })),
      }),
    ]);
    res.json(await prisma.feature.findUnique({
      where: { id: feature.id },
      include: { events: { orderBy: { position: "asc" } } },
    }));
  } catch (error) {
    next(error);
  }
});

featuresRouter.patch("/features/:featureId", async (req, res, next) => {
  try {
    const feature = await prisma.feature.findFirst({
      where: { id: req.params.featureId, app: { ownerProfileId: req.profileId } },
    });
    if (!feature) {
      res.status(404).json({ error: "Feature not found" });
      return;
    }
    const data = updateFeatureSchema.parse(req.body);
    await prisma.$transaction(async (transaction) => {
      if (data.events !== undefined) {
        await transaction.featureEvent.deleteMany({ where: { featureId: feature.id } });
        await transaction.featureEvent.createMany({
          data: data.events.map((eventName, position) => ({ featureId: feature.id, eventName, position })),
        });
      }
      if (data.name !== undefined) {
        await transaction.feature.update({ where: { id: feature.id }, data: { name: data.name } });
      }
    });
    res.json(await prisma.feature.findUnique({
      where: { id: feature.id },
      include: { events: { orderBy: { position: "asc" } } },
    }));
  } catch (error) {
    next(error);
  }
});

featuresRouter.delete("/features/:featureId", async (req, res, next) => {
  try {
    if (!req.profileId) {
      res.sendStatus(401);
      return;
    }
    // A repeated confirmation or retry may arrive after the row is gone.
    // Match this ID and owner together. The DB cascades to the ordered steps.
    await prisma.feature.deleteMany({
      where: { id: req.params.featureId, app: { ownerProfileId: req.profileId } },
    });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});
