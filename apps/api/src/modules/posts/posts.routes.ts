import { Router } from "express";

import { optionalAuth, requireAuth } from "../../middleware/auth.middleware.ts";
import { validateBody } from "../../middleware/validate.middleware.ts";
import { createCommentSchema, createPostSchema, updateCommentSchema, updatePostSchema } from "./posts.schemas.ts";
import * as controller from "./posts.controller.ts";

export const postsRouter: Router = Router();

postsRouter.get("/", optionalAuth, controller.list);
postsRouter.use(requireAuth);
postsRouter.post("/", validateBody(createPostSchema), controller.create);
postsRouter.get("/:postId", controller.get);
postsRouter.patch("/:postId", validateBody(updatePostSchema), controller.update);
postsRouter.delete("/:postId", controller.remove);
postsRouter.post("/:postId/like", controller.like);
postsRouter.delete("/:postId/like", controller.unlike);
postsRouter.post("/:postId/view", controller.view);
postsRouter.post("/:postId/reshare", controller.reshare);
postsRouter.post("/:postId/report", controller.reportPost);

postsRouter.get("/:postId/comments", controller.listComments);
postsRouter.post("/:postId/comments", validateBody(createCommentSchema), controller.createComment);
postsRouter.patch("/comments/:commentId", validateBody(updateCommentSchema), controller.updateComment);
postsRouter.delete("/comments/:commentId", controller.deleteComment);
postsRouter.post("/comments/:commentId/like", controller.likeComment);
postsRouter.delete("/comments/:commentId/like", controller.unlikeComment);
postsRouter.post("/comments/:commentId/report", controller.reportComment);
