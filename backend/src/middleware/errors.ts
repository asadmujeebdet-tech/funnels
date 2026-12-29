import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: "Invalid request", details: error.flatten() });
    return;
  }

  const message = error instanceof Error ? error.message : "Unexpected server error";
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  // Prisma can wrap Supavisor's error in the message of a generic connector error.
  const poolCode = /\bEMAXCONNSESSION\b/i.test(message) ? "EMAXCONNSESSION" : code;
  if (poolCode === "P2024" || poolCode === "P2037" || poolCode === "EMAXCONNSESSION") {
    console.error("Database connection pool exhausted", poolCode);
    res.set("Retry-After", "2");
    res.status(503).json({ code: "DATABASE_BUSY", error: "The database is busy. Please try again in a few seconds." });
    return;
  }
  // Expired/revoked Google refresh tokens surface as invalid_grant (OAuth) or UNAUTHENTICATED (gRPC code 16).
  if (/invalid_grant|invalid_rapt|Token has been expired or revoked/i.test(message) || code === 16) {
    res.status(403).json({ error: "Your Google connection has expired. Re-authenticate to continue loading analytics.", code: "GOOGLE_REAUTH_REQUIRED" });
    return;
  }
  if (code === "P2025") { res.status(404).json({ error: "This record no longer exists. Refresh and try again." }); return; }
  const status = error instanceof Error && "status" in error ? Number(error.status) : 500;
  if (status >= 500) {
    console.error(error);
  }
  res.status(status).json({ error: status >= 500 ? "An unexpected server error occurred. Please try again." : message });
};
