import type { RequestHandler } from "express";

import { prisma } from "../lib/prisma.ts";
import { env } from "../config/env.ts";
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

export const requireTrustedOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get("origin");
  if (!origin) {
    return next(new ApiError(403, "A trusted browser origin is required.", "CSRF_ORIGIN_MISSING"));
  }
  if (!env.corsOrigins.includes(origin)) {
    return next(new ApiError(403, "This origin is not allowed to perform this action.", "CSRF_ORIGIN_REJECTED"));
  }
  return next();
};

export const optionalAuth: RequestHandler = async (req, _res, next) => {
  const authorization = req.header("authorization");
  if (!authorization?.startsWith("Bearer ")) return next();
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return next();
  try {
    const claims = await verifyAccessToken(token);
    const user = await prisma.user.findFirst({
      where: { id: claims.userId, deletedAt: null },
      select: { role: true, tokenVersion: true },
    });
    if (user && user.tokenVersion === claims.tokenVersion) {
      req.userId = claims.userId;
      req.userRole = user.role;
    }
    return next();
  } catch {
    // Public feed remains readable when an optional/expired token is supplied.
    return next();
  }
};
