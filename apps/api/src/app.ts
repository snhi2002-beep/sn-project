import cors from "cors";
import express, { type Express } from "express";
import morgan from "morgan";

import { env } from "./config/env.ts";
import { errorHandler } from "./middleware/error-handler.middleware.ts";
import { notFoundHandler } from "./middleware/not-found.middleware.ts";
import { apiRouter } from "./routes/api.routes.ts";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");

  app.use(
    cors({
      origin: env.corsOrigins,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    }),
  );

  app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));

  app.get("/", (_req, res) => {
    return res.status(200).json({
      success: true,
      message: "Welcome to the Workbench API.",
      data: {
        api: "/api/v1",
        health: "/api/v1/health",
      },
    });
  });

  app.use("/api/v1", apiRouter);

  // Keep the original starter endpoints working while the API is migrated.
  app.get("/status", (_req, res) => {
    return res.status(200).json({ ok: true });
  });

  app.get("/message/:name", (req, res) => {
    return res.status(200).json({
      message: \`hello \${req.params.name}\`,
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
