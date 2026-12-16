import type { Server as HttpServer } from "node:http";
import { Server as SocketServer, type Socket } from "socket.io";

import { env } from "../config/env.ts";
import { ApiError } from "./api-error.ts";
import { prisma } from "./prisma.ts";
import { verifyAccessToken } from "./tokens.ts";
import { createConversationMessage } from "../modules/messages/messages.service.ts";

let io: SocketServer | undefined;
type Ack = (payload: { success: boolean; data?: unknown; message?: string }) => void;

export function emitUserEvent(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitConversationEvent(conversationId: string, event: string, payload: unknown): void {
  io?.to(`conversation:${conversationId}`).emit(event, payload);
}

async function isConversationParticipant(conversationId: string, userId: string): Promise<boolean> {
  const participant = await prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId, userId } },
    select: { userId: true },
  });
  return Boolean(participant);
}

export function attachSocketServer(server: HttpServer): SocketServer {
  io = new SocketServer(server, {
    path: env.socketPath,
    cors: { origin: env.corsOrigins, credentials: true, methods: ["GET", "POST"] },
    transports: ["websocket", "polling"],
    maxHttpBufferSize: 64 * 1024,
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.accessToken;
      if (typeof token !== "string" || token.length < 20) return next(new Error("Authentication required."));
      const claims = await verifyAccessToken(token);
      const user = await prisma.user.findFirst({
        where: { id: claims.userId, deletedAt: null },
        select: { role: true, tokenVersion: true },
      });
      if (!user || user.tokenVersion !== claims.tokenVersion) {
        return next(new Error("Session has been revoked."));
      }
      socket.data.userId = claims.userId;
      socket.data.role = user.role;
      return next();
    } catch {
      return next(new Error("Unauthorized."));
    }
  });

  io.on("connection", (socket: Socket) => {
    const userId = socket.data.userId as string;
    socket.join(`user:${userId}`);

    socket.on("conversation:join", async (payload: unknown, ack?: Ack) => {
      try {
        const conversationId =
          typeof payload === "object" && payload !== null &&
          "conversationId" in payload && typeof payload.conversationId === "string"
            ? payload.conversationId : "";
        if (!conversationId) throw new ApiError(400, "conversationId is required.");
        if (!(await isConversationParticipant(conversationId, userId))) {
          throw new ApiError(403, "You are not a member of this conversation.");
        }
        await socket.join(`conversation:${conversationId}`);
        ack?.({ success: true });
      } catch (error) {
        ack?.({ success: false, message: error instanceof Error ? error.message : "Could not join conversation." });
      }
    });

    socket.on("conversation:leave", (payload: unknown) => {
      if (typeof payload === "object" && payload !== null &&
        "conversationId" in payload && typeof payload.conversationId === "string") {
        void socket.leave(`conversation:${payload.conversationId}`);
      }
    });

    const handleTyping = async (payload: unknown, event: "typing:start" | "typing:stop") => {
      if (typeof payload !== "object" || payload === null ||
        !("conversationId" in payload) || typeof payload.conversationId !== "string") return;
      const { conversationId } = payload;
      if (!(await isConversationParticipant(conversationId, userId))) return;
      socket.to(`conversation:${conversationId}`).emit(event, { conversationId, userId });
    };
    socket.on("typing:start", (payload: unknown) => void handleTyping(payload, "typing:start").catch(() => undefined));
    socket.on("typing:stop", (payload: unknown) => void handleTyping(payload, "typing:stop").catch(() => undefined));

    socket.on("message:send", async (payload: unknown, ack?: Ack) => {
      try {
        if (typeof payload !== "object" || payload === null ||
          !("conversationId" in payload) || !("content" in payload) ||
          typeof payload.conversationId !== "string" || typeof payload.content !== "string") {
          throw new ApiError(400, "conversationId and content are required.");
        }
        const message = await createConversationMessage(userId, payload.conversationId, payload.content);
        emitConversationEvent(payload.conversationId, "message:new", message);
        ack?.({ success: true, data: message });
      } catch (error) {
        ack?.({ success: false, message: error instanceof Error ? error.message : "Message could not be sent." });
      }
    });

    socket.on("message:read", async (payload: unknown, ack?: Ack) => {
      try {
        const conversationId =
          typeof payload === "object" && payload !== null &&
          "conversationId" in payload && typeof payload.conversationId === "string"
            ? payload.conversationId : "";
        if (!conversationId) throw new ApiError(400, "conversationId is required.");
        const updated = await prisma.conversationParticipant.updateMany({
          where: { conversationId, userId },
          data: { lastReadAt: new Date() },
        });
        if (updated.count === 0) throw new ApiError(403, "You are not a member of this conversation.");
        emitConversationEvent(conversationId, "message:read", {
          conversationId, userId, readAt: new Date().toISOString(),
        });
        ack?.({ success: true });
      } catch (error) {
        ack?.({ success: false, message: error instanceof Error ? error.message : "Could not mark messages as read." });
      }
    });
  });

  return io;
}

export async function closeSocketServer(): Promise<void> {
  if (!io) return;
  const current = io;
  io = undefined;
  await new Promise<void>((resolve) => current.close(() => resolve()));
}
