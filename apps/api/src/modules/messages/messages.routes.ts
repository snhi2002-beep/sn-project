import { Router } from "express";

import { requireAuth } from "../../middleware/auth.middleware.ts";
import { validateBody } from "../../middleware/validate.middleware.ts";
import * as controller from "./messages.controller.ts";
import { createConversationSchema, sendMessageSchema } from "./messages.schemas.ts";

export const messagesRouter: Router = Router();

messagesRouter.use(requireAuth);
messagesRouter.get("/conversations", controller.listConversations);
messagesRouter.post("/conversations", validateBody(createConversationSchema), controller.createConversation);
messagesRouter.get("/conversations/:conversationId", controller.getConversation);
messagesRouter.get("/conversations/:conversationId/messages", controller.listMessages);
messagesRouter.post("/conversations/:conversationId/messages", validateBody(sendMessageSchema), controller.sendMessage);
messagesRouter.post("/conversations/:conversationId/read", controller.markRead);
messagesRouter.patch("/messages/:messageId", validateBody(sendMessageSchema), controller.updateMessage);
messagesRouter.delete("/messages/:messageId", controller.deleteMessage);
