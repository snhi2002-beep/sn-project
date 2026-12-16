import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { env } from "../../config/env.ts";
import { requireAuth, requireTrustedOrigin } from "../../middleware/auth.middleware.ts";
import { validateBody } from "../../middleware/validate.middleware.ts";
import * as controller from "./auth.controller.ts";
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth.schemas.ts";

export const authRouter: Router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: env.authRateLimitMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Try again later.",
  },
});

authRouter.post("/register", authLimiter, validateBody(registerSchema), controller.register);
authRouter.post("/login", authLimiter, validateBody(loginSchema), controller.login);
authRouter.post("/refresh", requireTrustedOrigin, authLimiter, controller.refresh);
authRouter.post("/logout", requireTrustedOrigin, controller.logout);
authRouter.post("/logout-all", requireAuth, controller.logoutAll);
authRouter.post("/forgot-password", authLimiter, validateBody(forgotPasswordSchema), controller.forgotPassword);
authRouter.post("/reset-password", authLimiter, validateBody(resetPasswordSchema), controller.resetPassword);
authRouter.post("/change-password", requireAuth, validateBody(changePasswordSchema), controller.changePassword);
authRouter.get("/me", requireAuth, controller.me);
