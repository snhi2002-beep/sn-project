import { createServer } from "node:http";

import { env } from "./config/env.ts";
import { closeSocketServer, attachSocketServer } from "./lib/socket.ts";
import { prisma } from "./lib/prisma.ts";
import { createApp } from "./app.ts";

const app = createApp();
const server = createServer(app);
attachSocketServer(server);

server.listen(env.port, env.host, () => {
  console.info(`Workbench API listening on http://localhost:${env.port}`);
  console.info(`Health check: http://localhost:${env.port}/api/v1/health`);
  console.info(`Socket.IO path: ${env.socketPath}`);
  if (!env.smtpHost) {
    console.warn("SMTP_HOST is not configured. Reset links will be logged only in development.");
  }
});

server.on("error", (error: NodeJS.ErrnoException) => {
  console.error("[api] Failed to start server:", error.message);
  process.exitCode = 1;
});

let isShuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (isShuttingDown) return;
  isShuttingDown = true;

  console.info(`${signal} received. Shutting down gracefully...`);

  const forceExit = setTimeout(() => {
    console.error("[api] Graceful shutdown timed out.");
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  try {
    await closeSocketServer();
    if (server.listening) {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    }
    await prisma.$disconnect();
    clearTimeout(forceExit);
    console.info("[api] Shutdown complete.");
  } catch (error) {
    console.error("[api] Shutdown failed:", error);
    process.exitCode = 1;
  }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
