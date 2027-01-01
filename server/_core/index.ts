import "dotenv/config";
import { createServer } from "http";
import { createApiApp } from "./app.js";
import { serveStatic, setupVite } from "./vite.js";
import { initializeWebSocketServer } from "./websocket.js";
import { registerScheduledTasks, stopAllScheduledTasks } from "../jobScheduler.js";
import { registerAllHandlers } from "../jobHandlers.js";
import { startJobProcessor, stopJobProcessor } from "../backgroundJobs.js";

/**
 * Long-running server (local / Render). On Vercel, api/index.ts serves
 * the same API app as a serverless function instead.
 */
async function startServer() {
  const app = createApiApp();
  const server = createServer(app);

  initializeWebSocketServer(server);

  let jobTimer: NodeJS.Timeout | undefined;
  try {
    registerAllHandlers();
    jobTimer = startJobProcessor();
    registerScheduledTasks();
  } catch (error) {
    console.error("[Server] Failed to initialize scheduler:", error);
  }

  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = parseInt(process.env.PORT || "3000");
  server.listen(port, () => {
    console.log(`FIDARAR AI server running on http://localhost:${port}/`);
  });

  const shutdown = (signal: string) => {
    console.log(`[Server] ${signal} received: closing HTTP server`);
    stopAllScheduledTasks();
    if (jobTimer) stopJobProcessor(jobTimer);
    server.close(() => process.exit(0));
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch(error => {
  console.error("[Server] Failed to start:", error);
  process.exit(1);
});
