import type { RequestHandler } from "express";

export const notFoundHandler: RequestHandler = (req, res) => {
  return res.status(404).json({
    success: false,
    message: \`Route not found: \${req.method} \${req.originalUrl}\`,
  });
};
