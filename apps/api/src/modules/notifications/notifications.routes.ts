import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware.ts";
import * as controller from "./notifications.controller.ts";

export const notificationsRouter: Router = Router();

notificationsRouter.use(requireAuth);
notificationsRouter.get("/", controller.list);
notificationsRouter.patch("/read-all", controller.markAllRead);
notificationsRouter.patch("/:notificationId/read", controller.markRead);
