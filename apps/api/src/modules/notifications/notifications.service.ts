import type { NotificationType } from "../../generated/prisma/client.ts";

import { prisma } from "../../lib/prisma.ts";
import { emitUserEvent } from "../../lib/socket.ts";

export async function createNotification(input: {
  recipientId: string;
  actorId?: string | null;
  type: NotificationType;
  entityId?: string | null;
}): Promise<void> {
  if (input.actorId && input.actorId === input.recipientId) return;

  const notification = await prisma.notification.create({
    data: {
      recipientId: input.recipientId,
      actorId: input.actorId ?? null,
      type: input.type,
      entityId: input.entityId ?? null,
    },
    include: {
      actor: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          headline: true,
        },
      },
    },
  });

  emitUserEvent(input.recipientId, "notification:new", notification);
}

export async function listNotifications(userId: string, limit: number, cursor?: string) {
  const rows = await prisma.notification.findMany({
    where: { recipientId: userId },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      actor: {
        select: {
          id: true,
          fullName: true,
          avatarUrl: true,
          headline: true,
        },
      },
    },
  });

  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return {
    items: data,
    nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null,
  };
}

export async function unreadNotificationCount(userId: string): Promise<number> {
  return prisma.notification.count({
    where: { recipientId: userId, readAt: null },
  });
}

export async function markNotificationRead(userId: string, notificationId: string): Promise<void> {
  await prisma.notification.updateMany({
    where: { id: notificationId, recipientId: userId, readAt: null },
    data: { readAt: new Date() },
  });
}

export async function markAllNotificationsRead(userId: string): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { recipientId: userId, readAt: null },
    data: { readAt: new Date() },
  });
  return result.count;
}
