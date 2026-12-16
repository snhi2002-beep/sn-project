import { log } from "@repo/logger";

import { createApp } from "./app.ts";
import { env } from "./config/env.ts";

const app = createApp();
const server = app.listen(env.port, () => {
  log(`Workbench API listening on http://localhost:${env.port}`);
  log(`Health check: http://localhost:${env.port}/api/v1/health`);
});

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error("[api] Failed to start server:", error.message);
  process.exitCode = 1;
});

let isShuttingDown = false;

function shutdown(signal: NodeJS.Signals): void {
  if (isShuttingDown) return;
  isShuttingDown = true;

  log(`${signal} received. Closing HTTP server...`);

  server.close((error) => {
    if (error) {
      console.error("[api] Error while closing server:", error);
      process.exitCode = 1;
      return;
    }

    log("HTTP server closed.");
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
