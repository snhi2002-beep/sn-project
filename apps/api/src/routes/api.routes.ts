import { Router } from "express";
import { requireRouteParam } from "../lib/route-param.ts";

import { prisma } from "../lib/prisma.ts";
import { authRouter } from "../modules/auth/auth.routes.ts";
import { adminRouter } from "../modules/admin/admin.routes.ts";
import { messagesRouter } from "../modules/messages/messages.routes.ts";
import { notificationsRouter } from "../modules/notifications/notifications.routes.ts";
import { postsRouter } from "../modules/posts/posts.routes.ts";
import { searchRouter } from "../modules/search/search.routes.ts";
import { socialRouter } from "../modules/social/social.routes.ts";
import { usersRouter } from "../modules/users/users.routes.ts";

export const apiRouter: Router = Router();

apiRouter.get("/", (_req, res) =>
  res.status(200).json({
    success: true,
    message: "Workbench API is running.",
    data: { name: "Workbench API", version: "1.0.0" },
  }),
);

apiRouter.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return res.status(200).json({
      success: true,
      message: "API and database are healthy.",
      data: {
        status: "ok",
        database: "connected",
        timestamp: new Date().toISOString(),
        uptime: Math.floor(process.uptime()),
      },
    });
  } catch {
    return res.status(503).json({
      success: false,
      message: "The API is running but the database is unavailable.",
      data: {
        status: "degraded",
        database: "disconnected",
        timestamp: new Date().toISOString(),
      },
    });
  }
});

apiRouter.get("/hello/:name", (req, res) => {
  const name = requireRouteParam(req, "name").trim();
  if (name.length === 0 || name.length > 80) {
    return res.status(400).json({
      success: false,
      message: "Name must contain between 1 and 80 characters.",
    });
  }
  return res.status(200).json({
    success: true,
    data: { message: `Hello, ${name}!` },
  });
});

apiRouter.use("/auth", authRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/posts", postsRouter);
apiRouter.use("/users", usersRouter);
apiRouter.use(socialRouter);
apiRouter.use(messagesRouter);
apiRouter.use("/notifications", notificationsRouter);
apiRouter.use("/search", searchRouter);

// Backwards-compatible starter endpoints.
apiRouter.get("/status", (_req, res) => res.json({ ok: true }));
apiRouter.get("/message/:name", (req, res) =>
  res.json({ message: `hello ${requireRouteParam(req, "name")}` }),
);
