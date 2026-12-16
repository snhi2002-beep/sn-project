import cors from "cors";
import cookieParser from "cookie-parser";
import express, { type Express } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import morgan from "morgan";

import { env } from "./config/env.ts";
import { ApiError } from "./lib/api-error.ts";
import { errorHandler } from "./middleware/error-handler.middleware.ts";
import { notFoundHandler } from "./middleware/not-found.middleware.ts";
import { requestId } from "./middleware/request-id.middleware.ts";
import { apiRouter } from "./routes/api.routes.ts";

export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  if (env.isProduction) app.set("trust proxy", 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new ApiError(403, "Origin is not allowed by CORS.", "CORS_ORIGIN_REJECTED"));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Request-Id"],
      exposedHeaders: ["X-Request-Id", "RateLimit", "RateLimit-Policy"],
    }),
  );

  app.use(requestId);
  app.use(morgan(env.isProduction ? "combined" : "dev"));
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ extended: true, limit: "1mb" }));
  app.use(cookieParser());

  app.use(
    "/api",
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: "draft-8",
      legacyHeaders: false,
      skip: (req) => req.path.startsWith("/v1/auth"),
    }),
  );

  app.get("/", (_req, res) =>
    res.status(200).json({
      success: true,
      message: "Welcome to the Workbench API.",
      data: { api: "/api/v1", health: "/api/v1/health" },
    }),
  );

  app.use("/api/v1", apiRouter);

  // Preserve the two original starter endpoints.
  app.get("/status", (_req, res) => res.json({ ok: true }));
  app.get("/message/:name", (req, res) =>
    res.json({ message: `hello ${req.params.name}` }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
