import { Router } from "express";

export const apiRouter = Router();

apiRouter.get("/", (_req, res) => {
  return res.status(200).json({
    success: true,
    message: "Workbench API is running.",
    data: {
      name: "Workbench API",
      version: "1.0.0",
    },
  });
});

apiRouter.get("/health", (_req, res) => {
  return res.status(200).json({
    success: true,
    message: "API is healthy.",
    data: {
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: Math.floor(process.uptime()),
    },
  });
});

apiRouter.get("/hello/:name", (req, res) => {
  const name = req.params.name.trim();

  if (name.length === 0 || name.length > 80) {
    return res.status(400).json({
      success: false,
      message: "Name must contain between 1 and 80 characters.",
    });
  }

  return res.status(200).json({
    success: true,
    message: "Greeting generated successfully.",
    data: {
      message: \`Hello, \${name}!\`,
    },
  });
});
