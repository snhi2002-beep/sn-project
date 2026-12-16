import type { ErrorRequestHandler } from "express";
import { Prisma } from "../generated/prisma/client.ts";
import { ZodError } from "zod";

import { ApiError } from "../lib/api-error.ts";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req,
  res,
  _next,
) => {
  if (res.headersSent) return;

  let statusCode = 500;
  let code = "INTERNAL_SERVER_ERROR";
  let message = "An unexpected error occurred.";
  let details: unknown;

  if (error instanceof ZodError) {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = "Request validation failed.";
    details = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
  } else if (error instanceof ApiError) {
    statusCode = error.statusCode;
    code = error.code;
    message = error.message;
    details = error.details;
  } else if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2002") {
      statusCode = 409;
      code = "RESOURCE_CONFLICT";
      message = "A record with these details already exists.";
    } else if (error.code === "P2025") {
      statusCode = 404;
      code = "RESOURCE_NOT_FOUND";
      message = "The requested resource could not be found.";
    } else if (error.code === "P2003") {
      statusCode = 400;
      code = "INVALID_RELATION";
      message = "The request references a resource that does not exist.";
    }
  } else if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number" &&
    error.status >= 400 &&
    error.status < 500
  ) {
    statusCode = error.status;
    code = statusCode === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST";
    message =
      statusCode === 413
        ? "Request body is too large."
        : "Request could not be processed.";
  }

  if (statusCode >= 500) {
    console.error("[api:error]", {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      error,
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    error: {
      code,
      ...(details ? { details } : {}),
      requestId: req.requestId,
    },
  });
};
