import type { Request, Response } from "express";
import { requireRouteParam } from "../../lib/route-param.ts";
import { z } from "zod";

import { ApiError } from "../../lib/api-error.ts";
import * as service from "./notifications.service.ts";

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
});

export async function list(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  const query = listQuery.parse(req.query);
  const [result, unreadCount] = await Promise.all([
    service.listNotifications(req.userId, query.limit, query.cursor),
    service.unreadNotificationCount(req.userId),
  ]);

  return res.json({
    success: true,
    data: {
      ...result,
      unreadCount,
    },
  });
}

export async function markRead(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  await service.markNotificationRead(req.userId, requireRouteParam(req, "notificationId"));
  return res.json({ success: true, message: "Notification marked as read." });
}

export async function markAllRead(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  const updatedCount = await service.markAllNotificationsRead(req.userId);
  return res.json({
    success: true,
    message: "Notifications marked as read.",
    data: { updatedCount },
  });
}
