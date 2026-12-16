import { Router } from "express";

import { requireAdmin, requireAuth } from "../../middleware/auth.middleware.ts";
import * as controller from "./admin.controller.ts";

export const adminRouter: Router = Router();

adminRouter.use(requireAuth, requireAdmin);
adminRouter.get("/overview", controller.getOverview);
adminRouter.get("/reports", controller.listReports);
adminRouter.patch("/reports/:reportId", controller.updateReport);
