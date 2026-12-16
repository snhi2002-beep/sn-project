import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware.ts";
import * as controller from "./search.controller.ts";

export const searchRouter: Router = Router();

searchRouter.use(requireAuth);
searchRouter.get("/", controller.search);
searchRouter.get("/trending", controller.trending);
