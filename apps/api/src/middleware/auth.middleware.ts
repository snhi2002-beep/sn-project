import type { RequestHandler } from "express";

import { ApiError } from "../lib/api-error.ts";
import { verifyAccessToken } from "../lib/tokens.ts";

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const authorization = req.header("authorization");
  if (!authorization?.startsWith("Bearer ")) {
    return next(new ApiError(401, "Authentication is required.", "UNAUTHENTICATED"));
  }
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return next(new ApiError(401, "Authentication is required.", "UNAUTHENTICATED"));

  try {
    const claims = await verifyAccessToken(token);
    req.userId = claims.userId;
    req.userRole = claims.role;
    return next();
  } catch (error) {
    return next(error);
  }
};

export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.userRole !== "ADMIN") {
    return next(new ApiError(403, "Administrator access is required.", "FORBIDDEN"));
  }
  return next();
};
