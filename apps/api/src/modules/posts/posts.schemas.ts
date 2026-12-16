import { z } from "zod";

export const createPostSchema = z.object({
  content: z.string().trim().min(1).max(10_000),
});

export const updatePostSchema = z.object({
  content: z.string().trim().min(1).max(10_000),
});

export const createCommentSchema = z.object({
  content: z.string().trim().min(1).max(3_000),
  parentId: z.string().uuid().optional(),
});

export const updateCommentSchema = z.object({
  content: z.string().trim().min(1).max(3_000),
});

export const listPostsSchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().uuid().optional(),
  q: z.string().trim().max(200).optional(),
});
