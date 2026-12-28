import { Router } from "express";
import { prisma } from "../config/prisma";
import { requireAuth } from "../middleware/auth";
import { createAppSchema } from "../schemas/app";
import { getOwnedApp, listApps } from "../services/apps";
import { getGooglePlayIcon, getGooglePlayMetadata } from "../services/google-play";

export const appsRouter = Router();
appsRouter.use(requireAuth);

appsRouter.get("/", async (req, res, next) => {
  try {
    res.json(await listApps(req.profileId!));
  } catch (error) {
    next(error);
  }
});

appsRouter.post("/", async (req, res, next) => {
  try {
    const data = createAppSchema.parse(req.body);
    const app = await prisma.app.create({
      data: {
        name: data.name,
        ga4PropertyId: data.ga4PropertyId || null,
        packageName: data.packageName ?? null,
        appUrl: data.appUrl ?? null,
        appIconData: data.appIconData ?? null,
        appIconUrl: data.appIconUrl ?? null,
        ownerProfileId: req.profileId!,
      },
    });
    res.status(201).json(app);
  } catch (error) {
    next(error);
  }
});

appsRouter.post("/google-play-icon", async (req, res, next) => {
  try {
    const appUrl = String(req.body?.appUrl ?? "").trim();
    res.json(await getGooglePlayIcon(appUrl));
  } catch (error) {
    next(error);
  }
});


appsRouter.get("/:appId/google-play-metadata", async (req, res, next) => {
  try {
    const app = await getOwnedApp(req.params.appId, req.profileId!);
    if (!app.appUrl && !app.packageName) {
      res.json({ latestVersion: null, lastUpdated: null });
      return;
    }
    const appUrl = app.appUrl || `https://play.google.com/store/apps/details?id=${encodeURIComponent(app.packageName!)}`;
    res.json(await getGooglePlayMetadata(appUrl));
  } catch (error) {
    next(error);
  }
});

appsRouter.patch("/:appId", async (req, res, next) => {
  try {
    await getOwnedApp(req.params.appId, req.profileId!);
    const data = createAppSchema.partial().parse(req.body);
    res.json(await prisma.app.update({
      where: { id: req.params.appId },
      data: {
        ...data,
        ga4PropertyId: data.ga4PropertyId === "" ? null : data.ga4PropertyId,
      },
    }));
  } catch (error) {
    next(error);
  }
});

appsRouter.delete("/:appId", async (req, res, next) => {
  try {
    // A retry can arrive after the first request removed the app. Scope the single
    // delete by both keys and allow zero matches without exposing other owners' IDs.
    if (!req.profileId) {
      res.sendStatus(401);
      return;
    }
    await prisma.app.deleteMany({ where: { id: req.params.appId, ownerProfileId: req.profileId } });
    res.status(204).end();
  } catch (error) {
    next(error);
  }
});
