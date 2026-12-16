import type { Request, Response } from "express";
import { z } from "zod";

import { ApiError } from "../../lib/api-error.ts";
import * as service from "./posts.service.ts";
import { createCommentSchema, createPostSchema, createReportSchema, createReshareSchema, listPostsSchema, updateCommentSchema, updatePostSchema } from "./posts.schemas.ts";

function requireUserId(req: Request): string {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  return req.userId;
}

export async function list(req: Request, res: Response): Promise<Response> {
  const userId = requireUserId(req);
  const query = listPostsSchema.parse(req.query);
  const data = await service.listPosts({
    viewerId: userId,
    limit: query.limit,
    cursor: query.cursor,
    query: query.q,
  });
  return res.json({ success: true, data });
}

export async function create(req: Request, res: Response): Promise<Response> {
  const post = await service.createPost(requireUserId(req), createPostSchema.parse(req.body).content);
  return res.status(201).json({ success: true, message: "Post published.", data: { post } });
}

export async function get(req: Request, res: Response): Promise<Response> {
  const post = await service.getPost(req.params.postId, requireUserId(req));
  return res.json({ success: true, data: { post } });
}

export async function update(req: Request, res: Response): Promise<Response> {
  const post = await service.updatePost(
    req.params.postId,
    requireUserId(req),
    updatePostSchema.parse(req.body).content,
    req.userRole === "ADMIN",
  );
  return res.json({ success: true, message: "Post updated.", data: { post } });
}

export async function remove(req: Request, res: Response): Promise<Response> {
  await service.deletePost(req.params.postId, requireUserId(req), req.userRole === "ADMIN");
  return res.json({ success: true, message: "Post deleted." });
}

export async function like(req: Request, res: Response): Promise<Response> {
  await service.likePost(req.params.postId, requireUserId(req));
  return res.status(201).json({ success: true, message: "Post liked." });
}

export async function unlike(req: Request, res: Response): Promise<Response> {
  await service.unlikePost(req.params.postId, requireUserId(req));
  return res.json({ success: true, message: "Post unliked." });
}

export async function view(req: Request, res: Response): Promise<Response> {
  await service.recordPostView(req.params.postId, requireUserId(req));
  return res.status(204).send();
}

export async function listComments(req: Request, res: Response): Promise<Response> {
  const query = z.object({
    limit: z.coerce.number().int().min(1).max(50).default(20),
    cursor: z.string().uuid().optional(),
  }).parse(req.query);

  const data = await service.listComments(
    req.params.postId,
    requireUserId(req),
    query.limit,
    query.cursor,
  );
  return res.json({ success: true, data });
}

export async function createComment(req: Request, res: Response): Promise<Response> {
  const input = createCommentSchema.parse(req.body);
  const comment = await service.createComment(
    req.params.postId,
    requireUserId(req),
    input.content,
    input.parentId,
  );
  return res.status(201).json({ success: true, message: "Comment added.", data: { comment } });
}

export async function updateComment(req: Request, res: Response): Promise<Response> {
  const comment = await service.updateComment(
    req.params.commentId,
    requireUserId(req),
    updateCommentSchema.parse(req.body).content,
    req.userRole === "ADMIN",
  );
  return res.json({ success: true, message: "Comment updated.", data: { comment } });
}

export async function deleteComment(req: Request, res: Response): Promise<Response> {
  await service.deleteComment(req.params.commentId, requireUserId(req), req.userRole === "ADMIN");
  return res.json({ success: true, message: "Comment deleted." });
}

export async function likeComment(req: Request, res: Response): Promise<Response> {
  await service.likeComment(req.params.commentId, requireUserId(req));
  return res.status(201).json({ success: true, message: "Comment liked." });
}

export async function unlikeComment(req: Request, res: Response): Promise<Response> {
  await service.unlikeComment(req.params.commentId, requireUserId(req));
  return res.json({ success: true, message: "Comment unliked." });
}


export async function reshare(req: Request, res: Response): Promise<Response> {
  const input = createReshareSchema.parse(req.body ?? {});
  const post = await service.resharePost(
    req.params.postId,
    requireUserId(req),
    input.content,
  );
  return res.status(201).json({
    success: true,
    message: "Post reshared to your feed.",
    data: { post },
  });
}

export async function reportComment(req: Request, res: Response): Promise<Response> {
  const input = createReportSchema.parse(req.body ?? {});
  await service.reportComment(
    req.params.commentId,
    requireUserId(req),
    input.reason,
    input.details,
  );
  return res.status(201).json({
    success: true,
    message: "Thank you. Your report has been submitted for review.",
  });
}


export async function reportPost(req: Request, res: Response): Promise<Response> {
  const input = createReportSchema.parse(req.body ?? {});
  await service.reportPost(
    req.params.postId,
    requireUserId(req),
    input.reason,
    input.details,
  );
  return res.status(201).json({
    success: true,
    message: "Thank you. Your report has been submitted for review.",
  });
}
