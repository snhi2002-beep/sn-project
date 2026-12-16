import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _req,
  res,
  next,
) => {
  if (res.headersSent) {
    return next(error);
  }

  const possibleStatus =
    typeof error === "object" && error !== null && "status" in error
      ? error.status
      : undefined;

  const statusCode =
    typeof possibleStatus === "number" &&
    possibleStatus >= 400 &&
    possibleStatus <= 599
      ? possibleStatus
      : 500;

  const isServerError = statusCode >= 500;
  const message =
    error instanceof Error && !isServerError
      ? error.message
      : isServerError
        ? "Internal server error."
        : "Request could not be processed.";

  if (isServerError) {
    console.error("[api] Unhandled request error:", error);
  }

  return res.status(statusCode).json({
    success: false,
    message,
  });
};
