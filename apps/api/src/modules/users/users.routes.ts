import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware.ts";
import * as controller from "./users.controller.ts";

export const usersRouter: Router = Router();

usersRouter.use(requireAuth);
usersRouter.get("/me/stats", controller.getMyStats);
usersRouter.patch("/me", controller.updateMe);
usersRouter.get("/suggestions", controller.suggestions);
usersRouter.get("/:userId/followers", controller.followers);
usersRouter.get("/:userId/following", controller.following);
usersRouter.get("/:userId/posts", controller.getUserPosts);
usersRouter.get("/:userId/presence", controller.getPresence);
usersRouter.get("/:userId", controller.getProfile);
