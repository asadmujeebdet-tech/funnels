import { app } from "../backend/src/app";

// Vercel invokes the existing Express application for every /api/* request.
// Render continues to start the same app through backend/src/server.ts.
export default app;
