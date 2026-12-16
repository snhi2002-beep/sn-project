import type { Request, Response } from "express";
import { requireRouteParam } from "../../lib/route-param.ts";
import { ApiError } from "../../lib/api-error.ts";
import { prisma } from "../../lib/prisma.ts";
import { isUserOnline } from "../../lib/socket.ts";
import { updateProfileSchema, paginationSchema } from "./users.schemas.ts";

const userPublicSelect = {
  id: true,
  fullName: true,
  headline: true,
  bio: true,
  location: true,
  avatarUrl: true,
  createdAt: true,
} as const;

function requireUserId(req: Request): string {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  return req.userId;
}

export async function updateMe(req: Request, res: Response): Promise<Response> {
  const userId = requireUserId(req);
  const input = updateProfileSchema.parse(req.body);

  const user = await prisma.user.update({
    where: { id: userId },
    data: input,
    select: userPublicSelect,
  });

  return res.json({ success: true, message: "Profile updated.", data: { user } });
}

export async function getMyStats(req: Request, res: Response): Promise<Response> {
  const userId = requireUserId(req);

  const [posts, followers, following, profileViews, postViews] = await Promise.all([
    prisma.post.count({ where: { authorId: userId, deletedAt: null } }),
    prisma.follow.count({ where: { followingId: userId } }),
    prisma.follow.count({ where: { followerId: userId } }),
    prisma.profileView.aggregate({
      where: { profileId: userId },
      _sum: { viewCount: true },
    }),
    prisma.postView.aggregate({
      where: { post: { authorId: userId, deletedAt: null } },
      _sum: { viewCount: true },
    }),
  ]);

  return res.json({
    success: true,
    data: {
      posts,
      followers,
      following,
      profileViews: profileViews._sum.viewCount ?? 0,
      postImpressions: postViews._sum.viewCount ?? 0,
    },
  });
}

export async function getProfile(req: Request, res: Response): Promise<Response> {
  const viewerId = requireUserId(req);
  const profileId = requireRouteParam(req, "userId");

  const profile = await prisma.user.findFirst({
    where: { id: profileId, deletedAt: null },
    select: {
      ...userPublicSelect,
      _count: {
        select: {
          posts: { where: { deletedAt: null } },
          followers: true,
          following: true,
        },
      },
    },
  });

  if (!profile) throw new ApiError(404, "User profile was not found.", "USER_NOT_FOUND");

  if (viewerId !== profileId) {
    await prisma.profileView.upsert({
      where: { profileId_viewerId: { profileId, viewerId } },
      create: { profileId, viewerId, viewCount: 1 },
      update: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
    });
  }

  const isFollowing = viewerId === profileId
    ? false
    : Boolean(await prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: viewerId, followingId: profileId } },
        select: { id: true },
      }));

  return res.json({
    success: true,
    data: {
      user: profile,
      isFollowing,
    },
  });
}

export async function suggestions(req: Request, res: Response): Promise<Response> {
  const userId = requireUserId(req);
  const query = paginationSchema.parse(req.query);

  const rows = await prisma.user.findMany({
    where: {
      id: { not: userId },
      deletedAt: null,
      followers: { none: { followerId: userId } },
    },
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    orderBy: [{ followers: { _count: "desc" } }, { createdAt: "desc" }],
    select: {
      ...userPublicSelect,
      _count: { select: { followers: true } },
    },
  });

  const hasMore = rows.length > query.limit;
  const items = hasMore ? rows.slice(0, query.limit) : rows;

  return res.json({
    success: true,
    data: {
      items,
      nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null,
    },
  });
}

async function listConnections(
  req: Request,
  res: Response,
  direction: "followers" | "following",
): Promise<Response> {
  const profileId = requireRouteParam(req, "userId");
  const query = paginationSchema.parse(req.query);

  const user = await prisma.user.findFirst({
    where: { id: profileId, deletedAt: null },
    select: { id: true },
  });
  if (!user) throw new ApiError(404, "User profile was not found.");

  const rows = await prisma.follow.findMany({
    where: direction === "followers"
      ? { followingId: profileId }
      : { followerId: profileId },
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      follower: { select: userPublicSelect },
      following: { select: userPublicSelect },
    },
  });

  const hasMore = rows.length > query.limit;
  const data = hasMore ? rows.slice(0, query.limit) : rows;

  return res.json({
    success: true,
    data: {
      items: data.map((row) => direction === "followers" ? row.follower : row.following),
      nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null,
    },
  });
}

export async function followers(req: Request, res: Response): Promise<Response> {
  return listConnections(req, res, "followers");
}

export async function following(req: Request, res: Response): Promise<Response> {
  return listConnections(req, res, "following");
}

export async function getUserPosts(req: Request, res: Response): Promise<Response> {
  const viewerId = requireUserId(req);
  const authorId = requireRouteParam(req, "userId");
  const query = paginationSchema.parse(req.query);

  const rows = await prisma.post.findMany({
    where: { authorId, deletedAt: null },
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      author: { select: userPublicSelect },
      likes: { where: { userId: viewerId }, select: { userId: true } },
      _count: {
        select: {
          likes: true,
          comments: { where: { deletedAt: null, parentId: null } },
        },
      },
      tags: { include: { tag: { select: { id: true, name: true } } } },
    },
  });

  const hasMore = rows.length > query.limit;
  const data = hasMore ? rows.slice(0, query.limit) : rows;

  return res.json({
    success: true,
    data: {
      items: data.map(({ likes, _count, tags, ...post }) => ({
        ...post,
        likeCount: _count.likes,
        commentCount: _count.comments,
        isLiked: likes.length > 0,
        tags: tags.map((item) => item.tag),
      })),
      nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null,
    },
  });
}


export async function getPresence(req: Request, res: Response): Promise<Response> {
  const viewerId = requireUserId(req);
  const targetId = requireRouteParam(req, "userId");

  if (viewerId !== targetId) {
    const follows = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: targetId } },
      select: { id: true },
    });
    if (!follows) {
      throw new ApiError(403, "You must follow this user to view their presence.", "PRESENCE_FORBIDDEN");
    }
  }

  return res.json({
    success: true,
    data: { userId: targetId, online: isUserOnline(targetId) },
  });
}
