import { ApiError } from "../../lib/api-error.ts";
import { prisma } from "../../lib/prisma.ts";
import { createNotification } from "../notifications/notifications.service.ts";

const userSelect = {
  id: true,
  fullName: true,
  headline: true,
  avatarUrl: true,
} as const;

function directKeyFor(firstUserId: string, secondUserId: string): string {
  return [firstUserId, secondUserId].sort().join(":");
}

export async function createDirectConversation(userId: string, participantId: string) {
  if (userId === participantId) {
    throw new ApiError(400, "You cannot start a conversation with yourself.");
  }

  const otherUser = await prisma.user.findFirst({
    where: { id: participantId, deletedAt: null },
    select: { id: true },
  });
  if (!otherUser) throw new ApiError(404, "User was not found.", "USER_NOT_FOUND");

  const directKey = directKeyFor(userId, participantId);

  const conversation = await prisma.conversation.upsert({
    where: { directKey },
    create: {
      type: "DIRECT",
      directKey,
      participants: {
        create: [{ userId }, { userId: participantId }],
      },
    },
    update: {},
    include: {
      participants: {
        include: { user: { select: userSelect } },
      },
    },
  });

  return conversation;
}

export async function listConversations(userId: string, limit: number, cursor?: string) {
  const rows = await prisma.conversationParticipant.findMany({
    where: { userId },
    take: limit + 1,
    ...(cursor
      ? { cursor: { conversationId_userId: { conversationId: cursor, userId } }, skip: 1 }
      : {}),
    orderBy: [{ conversation: { lastMessageAt: "desc" } }, { conversationId: "desc" }],
    include: {
      conversation: {
        include: {
          participants: {
            where: { userId: { not: userId } },
            include: { user: { select: userSelect } },
          },
          messages: {
            where: { deletedAt: null },
            take: 1,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            include: { sender: { select: userSelect } },
          },
        },
      },
    },
  });

  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;

  const items = await Promise.all(
    data.map(async (participant) => {
      const conversation = participant.conversation;
      const unreadCount = await prisma.message.count({
        where: {
          conversationId: conversation.id,
          senderId: { not: userId },
          deletedAt: null,
          ...(participant.lastReadAt ? { createdAt: { gt: participant.lastReadAt } } : {}),
        },
      });

      return {
        id: conversation.id,
        type: conversation.type,
        createdAt: conversation.createdAt,
        lastMessageAt: conversation.lastMessageAt,
        participant: conversation.participants[0]?.user ?? null,
        lastMessage: conversation.messages[0] ?? null,
        unreadCount,
      };
    }),
  );

  return {
    items,
    nextCursor: hasMore ? data[data.length - 1]?.conversationId ?? null : null,
  };
}

async function assertParticipant(conversationId: string, userId: string) {
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { conversationId: true, lastReadAt: true },
  });
  if (!participant) {
    throw new ApiError(403, "You are not a member of this conversation.", "CONVERSATION_FORBIDDEN");
  }
  return participant;
}

export async function getConversation(conversationId: string, userId: string) {
  await assertParticipant(conversationId, userId);
  return prisma.conversation.findUniqueOrThrow({
    where: { id: conversationId },
    include: {
      participants: {
        include: { user: { select: userSelect } },
      },
    },
  });
}

export async function listMessages(
  conversationId: string,
  userId: string,
  limit: number,
  cursor?: string,
) {
  await assertParticipant(conversationId, userId);

  const rows = await prisma.message.findMany({
    where: { conversationId, deletedAt: null },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: { sender: { select: userSelect } },
  });

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;

  return {
    items: items.reverse(),
    nextCursor: hasMore ? items[0]?.id ?? null : null,
  };
}

export async function createConversationMessage(
  senderId: string,
  conversationId: string,
  rawContent: string,
) {
  const content = rawContent.trim();
  if (!content || content.length > 5_000) {
    throw new ApiError(400, "Message must contain between 1 and 5000 characters.");
  }

  await assertParticipant(conversationId, senderId);
  const message = await prisma.$transaction(async (tx) => {
    const created = await tx.message.create({
      data: { conversationId, senderId, content },
      include: { sender: { select: userSelect } },
    });

    await tx.conversation.update({
      where: { id: conversationId },
      data: { lastMessageAt: created.createdAt },
    });

    await tx.conversationParticipant.update({
      where: { conversationId_userId: { conversationId, userId: senderId } },
      data: { lastReadAt: created.createdAt },
    });

    return created;
  });

  const recipients = await prisma.conversationParticipant.findMany({
    where: { conversationId, userId: { not: senderId } },
    select: { userId: true },
  });

  await Promise.all(
    recipients.map((recipient) =>
      createNotification({
        recipientId: recipient.userId,
        actorId: senderId,
        type: "MESSAGE",
        entityId: conversationId,
      }),
    ),
  );

  return message;
}

export async function markConversationRead(conversationId: string, userId: string): Promise<Date> {
  const participant = await assertParticipant(conversationId, userId);
  const readAt = new Date();

  await prisma.conversationParticipant.update({
    where: { conversationId_userId: { conversationId, userId } },
    data: { lastReadAt: readAt },
  });

  return readAt;
}

export async function updateMessage(
  messageId: string,
  userId: string,
  content: string,
) {
  const message = await prisma.message.findFirst({
    where: { id: messageId, deletedAt: null },
    select: { id: true, senderId: true, conversationId: true },
  });
  if (!message) throw new ApiError(404, "Message was not found.", "MESSAGE_NOT_FOUND");
  if (message.senderId !== userId) {
    throw new ApiError(403, "You can only edit your own messages.", "FORBIDDEN");
  }

  const trimmed = content.trim();
  if (!trimmed || trimmed.length > 5_000) {
    throw new ApiError(400, "Message must contain between 1 and 5000 characters.");
  }

  return prisma.message.update({
    where: { id: messageId },
    data: { content: trimmed, editedAt: new Date() },
    include: { sender: { select: userSelect } },
  });
}

export async function deleteMessage(
  messageId: string,
  userId: string,
): Promise<{ conversationId: string }> {
  const message = await prisma.message.findFirst({
    where: { id: messageId, deletedAt: null },
    select: { id: true, senderId: true, conversationId: true },
  });
  if (!message) throw new ApiError(404, "Message was not found.", "MESSAGE_NOT_FOUND");
  if (message.senderId !== userId) {
    throw new ApiError(403, "You can only delete your own messages.", "FORBIDDEN");
  }

  await prisma.message.update({
    where: { id: messageId },
    data: { deletedAt: new Date(), content: "This message was deleted." },
  });

  return { conversationId: message.conversationId };
}
