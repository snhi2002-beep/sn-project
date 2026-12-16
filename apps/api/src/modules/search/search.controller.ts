import type { Request, Response } from "express";
import { z } from "zod";

import { ApiError } from "../../lib/api-error.ts";
import { prisma } from "../../lib/prisma.ts";

const searchQuery = z.object({
  q: z.string().trim().min(1).max(120),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

export async function search(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  const query = searchQuery.parse(req.query);

  const [users, posts] = await Promise.all([
    prisma.user.findMany({
      where: {
        id: { not: req.userId },
        deletedAt: null,
        OR: [
          { fullName: { contains: query.q, mode: "insensitive" } },
          { headline: { contains: query.q, mode: "insensitive" } },
          { location: { contains: query.q, mode: "insensitive" } },
        ],
      },
      take: query.limit,
      orderBy: { fullName: "asc" },
      select: {
        id: true,
        fullName: true,
        headline: true,
        location: true,
        avatarUrl: true,
      },
    }),
    prisma.post.findMany({
      where: {
        deletedAt: null,
        content: { contains: query.q, mode: "insensitive" },
      },
      take: query.limit,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      include: {
        author: {
          select: { id: true, fullName: true, headline: true, avatarUrl: true },
        },
        likes: { where: { userId: req.userId }, select: { userId: true } },
        _count: {
          select: {
            likes: true,
            comments: { where: { deletedAt: null } },
          },
        },
      },
    }),
  ]);

  return res.json({
    success: true,
    data: {
      users,
      posts: posts.map(({ likes, _count, ...post }) => ({
        ...post,
        likeCount: _count.likes,
        commentCount: _count.comments,
        isLiked: likes.length > 0,
      })),
    },
  });
}

export async function trending(_req: Request, res: Response): Promise<Response> {
  const popularTags = await prisma.postTag.groupBy({
    by: ["tagId"],
    where: { post: { deletedAt: null } },
    _count: { tagId: true },
    orderBy: { _count: { tagId: "desc" } },
    take: 10,
  });

  const tagIds = popularTags.map((item) => item.tagId);
  const tags = tagIds.length
    ? await prisma.tag.findMany({
        where: { id: { in: tagIds } },
        select: { id: true, name: true },
      })
    : [];

  const tagById = new Map(tags.map((tag) => [tag.id, tag]));
  const popularPosts = await prisma.post.findMany({
    where: { deletedAt: null },
    take: 5,
    orderBy: [
      { likes: { _count: "desc" } },
      { createdAt: "desc" },
    ],
    include: {
      author: {
        select: { id: true, fullName: true, headline: true, avatarUrl: true },
      },
      _count: { select: { likes: true, comments: true } },
    },
  });

  return res.json({
    success: true,
    data: {
      hashtags: popularTags.flatMap((item) => {
        const tag = tagById.get(item.tagId);
        return tag ? [{ ...tag, postCount: item._count.tagId }] : [];
      }),
      posts: popularPosts.map(({ _count, ...post }) => ({
        ...post,
        likeCount: _count.likes,
        commentCount: _count.comments,
      })),
    },
  });
}
