import type { Request } from "express";

import { ApiError } from "./api-error.ts";

/**
 * Express 5 route parameters may be typed as string | string[].
 * Route parameters used as database identifiers must be a single non-empty value.
 */
export function requireRouteParam(req: Request, name: string): string {
  const value = req.params[name];
  if (typeof value !== "string" || value.length === 0) {
    throw new ApiError(400, `Route parameter "${name}" is invalid.`, "INVALID_ROUTE_PARAMETER");
  }
  return value;
}
