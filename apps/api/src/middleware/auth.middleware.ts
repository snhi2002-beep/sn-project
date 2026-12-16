import type { RequestHandler } from "express";

import { prisma } from "../lib/prisma.ts";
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
    const user = await prisma.user.findFirst({
      where: { id: claims.userId, deletedAt: null },
      select: { role: true, tokenVersion: true },
    });

    if (!user || user.tokenVersion !== claims.tokenVersion) {
      throw new ApiError(401, "Your session has been revoked. Please sign in again.", "SESSION_REVOKED");
    }

    req.userId = claims.userId;
    req.userRole = user.role;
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
