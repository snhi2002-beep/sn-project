import type { RequestHandler } from "express";

import { ApiError } from "../lib/api-error.ts";

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  return next(
    new ApiError(
      404,
      `Route not found: ${req.method} ${req.originalUrl}`,
      "ROUTE_NOT_FOUND",
    ),
  );
};
