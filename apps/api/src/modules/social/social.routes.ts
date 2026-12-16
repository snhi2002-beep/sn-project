import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware.ts";
import * as controller from "./social.controller.ts";

export const socialRouter: Router = Router();

socialRouter.use(requireAuth);
socialRouter.post("/users/:userId/follow", controller.follow);
socialRouter.delete("/users/:userId/follow", controller.unfollow);
