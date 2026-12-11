import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request", details: error.flatten() });
    return;
  }

  const message = error instanceof Error ? error.message : "Unexpected server error";
  // Expired/revoked Google refresh tokens surface as invalid_grant (OAuth) or UNAUTHENTICATED (gRPC code 16).
  const grpcCode = typeof error === "object" && error !== null && "code" in error ? (error as { code?: unknown }).code : undefined;
  if (/invalid_grant|invalid_rapt|Token has been expired or revoked/i.test(message) || grpcCode === 16) {
    res.status(403).json({ error: "Your Google connection has expired. Re-authenticate to continue loading analytics.", code: "GOOGLE_REAUTH_REQUIRED" });
    return;
  }
  const status = error instanceof Error && "status" in error ? Number(error.status) : 500;
  if (status >= 500) {
    console.error(error);
  }
  res.status(status).json({ error: message });
};
