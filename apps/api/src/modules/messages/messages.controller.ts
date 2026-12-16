import type { Request, Response } from "express";
import { z } from "zod";

import { ApiError } from "../../lib/api-error.ts";
import { emitConversationEvent } from "../../lib/socket.ts";
import * as service from "./messages.service.ts";
import { createConversationSchema, listMessagesSchema, sendMessageSchema } from "./messages.schemas.ts";

function requireUserId(req: Request): string {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  return req.userId;
}

export async function createConversation(req: Request, res: Response): Promise<Response> {
  const input = createConversationSchema.parse(req.body);
  const conversation = await service.createDirectConversation(requireUserId(req), input.participantId);
  return res.status(201).json({
    success: true,
    message: "Conversation is ready.",
    data: { conversation },
  });
}

export async function listConversations(req: Request, res: Response): Promise<Response> {
  const query = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().uuid().optional(),
  }).parse(req.query);

  const data = await service.listConversations(
    requireUserId(req),
    query.limit,
    query.cursor,
  );

  return res.json({ success: true, data });
}

export async function getConversation(req: Request, res: Response): Promise<Response> {
  const conversation = await service.getConversation(
    req.params.conversationId,
    requireUserId(req),
  );
  return res.json({ success: true, data: { conversation } });
}

export async function listMessages(req: Request, res: Response): Promise<Response> {
  const query = listMessagesSchema.parse(req.query);
  const data = await service.listMessages(
    req.params.conversationId,
    requireUserId(req),
    query.limit,
    query.cursor,
  );
  return res.json({ success: true, data });
}

export async function sendMessage(req: Request, res: Response): Promise<Response> {
  const input = sendMessageSchema.parse(req.body);
  const message = await service.createConversationMessage(
    requireUserId(req),
    req.params.conversationId,
    input.content,
  );
  emitConversationEvent(req.params.conversationId, "message:new", message);
  return res.status(201).json({ success: true, data: { message } });
}

export async function markRead(req: Request, res: Response): Promise<Response> {
  const readAt = await service.markConversationRead(
    req.params.conversationId,
    requireUserId(req),
  );
  const payload = {
    conversationId: req.params.conversationId,
    userId: requireUserId(req),
    readAt: readAt.toISOString(),
  };
  emitConversationEvent(req.params.conversationId, "message:read", payload);
  return res.json({ success: true, data: payload });
}

export async function updateMessage(req: Request, res: Response): Promise<Response> {
  const input = sendMessageSchema.parse(req.body);
  const message = await service.updateMessage(
    req.params.messageId,
    requireUserId(req),
    input.content,
  );
  emitConversationEvent(message.conversationId, "message:updated", message);
  return res.json({ success: true, data: { message } });
}

export async function deleteMessage(req: Request, res: Response): Promise<Response> {
  const result = await service.deleteMessage(req.params.messageId, requireUserId(req));
  emitConversationEvent(result.conversationId, "message:deleted", {
    conversationId: result.conversationId,
    messageId: req.params.messageId,
  });
  return res.json({ success: true, message: "Message deleted." });
}
