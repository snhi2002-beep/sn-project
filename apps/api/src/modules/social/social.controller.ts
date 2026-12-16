import type { Request, Response } from "express";
import { requireRouteParam } from "../../lib/route-param.ts";

import { ApiError } from "../../lib/api-error.ts";
import { prisma } from "../../lib/prisma.ts";
import { createNotification } from "../notifications/notifications.service.ts";

function requireUserId(req: Request): string {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  return req.userId;
}

export async function follow(req: Request, res: Response): Promise<Response> {
  const followerId = requireUserId(req);
  const followingId = requireRouteParam(req, "userId");

  if (followerId === followingId) {
    throw new ApiError(400, "You cannot follow your own account.", "SELF_FOLLOW");
  }

  const target = await prisma.user.findFirst({
    where: { id: followingId, deletedAt: null },
    select: { id: true },
  });
  if (!target) throw new ApiError(404, "User was not found.", "USER_NOT_FOUND");

  const existingFollow = await prisma.follow.findUnique({
    where: { followerId_followingId: { followerId, followingId } },
    select: { id: true },
  });

  const relation = await prisma.follow.upsert({
    where: { followerId_followingId: { followerId, followingId } },
    create: { followerId, followingId },
    update: {},
    select: { id: true, createdAt: true },
  });

  if (!existingFollow) {
    await createNotification({
      recipientId: followingId,
      actorId: followerId,
      type: "FOLLOW",
      entityId: followerId,
    });
  }

  return res.status(201).json({
    success: true,
    message: "You are now following this person.",
    data: { follow: relation },
  });
}

export async function unfollow(req: Request, res: Response): Promise<Response> {
  const followerId = requireUserId(req);
  const followingId = requireRouteParam(req, "userId");

  await prisma.follow.deleteMany({
    where: { followerId, followingId },
  });

  return res.json({ success: true, message: "You have unfollowed this person." });
}
