import { Prisma } from "../../generated/prisma/client.ts";
import { ApiError } from "../../lib/api-error.ts";
import { prisma } from "../../lib/prisma.ts";
import { createNotification } from "../notifications/notifications.service.ts";

const authorSelect = {
  id: true,
  fullName: true,
  headline: true,
  avatarUrl: true,
} as const;

function parseHashtags(content: string): string[] {
  const matches = content.matchAll(/#([\p{L}\p{N}_]{1,63})/gu);
  return [...new Set([...matches].map((match) => match[1].toLowerCase()))].slice(0, 20);
}

async function applyPostTags(
  tx: Prisma.TransactionClient,
  postId: string,
  content: string,
): Promise<void> {
  const names = parseHashtags(content);
  if (names.length === 0) return;

  const tags = await Promise.all(
    names.map((name) =>
      tx.tag.upsert({
        where: { name },
        create: { name },
        update: {},
        select: { id: true },
      }),
    ),
  );

  await tx.postTag.createMany({
    data: tags.map((tag) => ({ postId, tagId: tag.id })),
    skipDuplicates: true,
  });
}

export async function createPost(authorId: string, content: string) {
  return prisma.$transaction(async (tx) => {
    const post = await tx.post.create({
      data: { authorId, content },
      include: {
        author: { select: authorSelect },
        _count: { select: { likes: true, comments: true } },
      },
    });
    await applyPostTags(tx, post.id, content);
    return { ...post, likeCount: 0, commentCount: 0, isLiked: false, tags: parseHashtags(content) };
  });
}

export async function listPosts(input: {
  viewerId?: string;
  authorId?: string;
  limit: number;
  cursor?: string;
  query?: string;
}) {
  const rows = await prisma.post.findMany({
    where: {
      deletedAt: null,
      ...(input.authorId ? { authorId: input.authorId } : {}),
      ...(input.query
        ? {
            OR: [
              { content: { contains: input.query, mode: "insensitive" } },
              { author: { fullName: { contains: input.query, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    take: input.limit + 1,
    ...(input.cursor ? { cursor: { id: input.cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      author: { select: authorSelect },
      ...(input.viewerId ? { likes: { where: { userId: input.viewerId }, select: { userId: true } } } : {}),
      _count: {
        select: {
          likes: true,
          comments: { where: { deletedAt: null } },
        },
      },
      tags: { include: { tag: { select: { id: true, name: true } } } },
      originalPost: {
        include: {
          author: { select: authorSelect },
          _count: { select: { likes: true, comments: { where: { deletedAt: null } } } },
        },
      },
    },
  });

  const hasMore = rows.length > input.limit;
  const data = hasMore ? rows.slice(0, input.limit) : rows;

  return {
    items: data.map((row) => {
      const { _count, tags, originalPost, ...post } = row;
      const likes = "likes" in row ? row.likes : [];
      return {
        ...post,
        likeCount: _count.likes,
        commentCount: _count.comments,
        isLiked: likes.length > 0,
        tags: tags.map((item) => item.tag),
        reshareOf: originalPost,
      };
    }),
    nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null,
  };
}

export async function getPost(postId: string, viewerId: string) {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    include: {
      author: { select: authorSelect },
      likes: { where: { userId: viewerId }, select: { userId: true } },
      _count: {
        select: {
          likes: true,
          comments: { where: { deletedAt: null } },
        },
      },
      tags: { include: { tag: { select: { id: true, name: true } } } },
      originalPost: {
        include: {
          author: { select: authorSelect },
          _count: { select: { likes: true, comments: { where: { deletedAt: null } } } },
        },
      },
    },
  });

  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");

  const { likes, _count, tags, originalPost, ...data } = post;
  return {
    ...data,
    likeCount: _count.likes,
    commentCount: _count.comments,
    isLiked: likes.length > 0,
    tags: tags.map((item) => item.tag),
    reshareOf: originalPost,
  };
}

export async function updatePost(
  postId: string,
  userId: string,
  content: string,
  isAdmin = false,
) {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true },
  });

  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");
  if (post.authorId !== userId && !isAdmin) {
    throw new ApiError(403, "You cannot edit this post.", "FORBIDDEN");
  }

  return prisma.$transaction(async (tx) => {
    const updated = await tx.post.update({
      where: { id: postId },
      data: { content },
      include: { author: { select: authorSelect } },
    });
    await tx.postTag.deleteMany({ where: { postId } });
    await applyPostTags(tx, postId, content);
    return updated;
  });
}

export async function deletePost(postId: string, userId: string, isAdmin = false): Promise<void> {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");
  if (post.authorId !== userId && !isAdmin) {
    throw new ApiError(403, "You cannot delete this post.", "FORBIDDEN");
  }
  await prisma.post.update({ where: { id: postId }, data: { deletedAt: new Date() } });
}

export async function likePost(postId: string, userId: string): Promise<void> {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");

  const existingLike = await prisma.postLike.findUnique({
    where: { postId_userId: { postId, userId } },
    select: { id: true },
  });

  await prisma.postLike.upsert({
    where: { postId_userId: { postId, userId } },
    create: { postId, userId },
    update: {},
  });

  if (!existingLike && post.authorId !== userId) {
    await createNotification({
      recipientId: post.authorId,
      actorId: userId,
      type: "POST_LIKE",
      entityId: postId,
    });
  }
}

export async function unlikePost(postId: string, userId: string): Promise<void> {
  await prisma.postLike.deleteMany({ where: { postId, userId } });
}

export async function recordPostView(postId: string, viewerId: string): Promise<void> {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");
  if (post.authorId === viewerId) return;

  await prisma.postView.upsert({
    where: { postId_viewerId: { postId, viewerId } },
    create: { postId, viewerId, viewCount: 1 },
    update: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
  });
}

const commentAuthorSelect = {
  id: true,
  fullName: true,
  avatarUrl: true,
  headline: true,
} as const;

export async function listComments(
  postId: string,
  viewerId: string,
  limit: number,
  cursor?: string,
) {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: { id: true },
  });
  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");

  const rows = await prisma.comment.findMany({
    where: { postId, parentId: null, deletedAt: null },
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: {
      author: { select: commentAuthorSelect },
      likes: { where: { userId: viewerId }, select: { userId: true } },
      _count: { select: { likes: true, replies: { where: { deletedAt: null } } } },
      replies: {
        where: { deletedAt: null },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: 50,
        include: {
          author: { select: commentAuthorSelect },
          likes: { where: { userId: viewerId }, select: { userId: true } },
          _count: { select: { likes: true } },
        },
      },
    },
  });

  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;

  return {
    items: data.map((comment) => ({
      ...comment,
      likeCount: comment._count.likes,
      replyCount: comment._count.replies,
      isLiked: comment.likes.length > 0,
      likes: undefined,
      _count: undefined,
      replies: comment.replies.map((reply) => ({
        ...reply,
        likeCount: reply._count.likes,
        isLiked: reply.likes.length > 0,
        likes: undefined,
        _count: undefined,
      })),
    })),
    nextCursor: hasMore ? data[data.length - 1]?.id ?? null : null,
  };
}

export async function createComment(
  postId: string,
  authorId: string,
  content: string,
  parentId?: string,
) {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");

  let notificationRecipient = post.authorId;
  if (parentId) {
    const parent = await prisma.comment.findFirst({
      where: { id: parentId, postId, parentId: null, deletedAt: null },
      select: { id: true, authorId: true },
    });
    if (!parent) throw new ApiError(400, "Replies must reference an existing top-level comment.");
    notificationRecipient = parent.authorId;
  }

  const comment = await prisma.comment.create({
    data: { postId, authorId, content, parentId },
    include: {
      author: { select: commentAuthorSelect },
      _count: { select: { likes: true } },
    },
  });

  await createNotification({
    recipientId: notificationRecipient,
    actorId: authorId,
    type: "COMMENT",
    entityId: postId,
  });

  return { ...comment, likeCount: comment._count.likes, isLiked: false };
}

export async function updateComment(
  commentId: string,
  userId: string,
  content: string,
  isAdmin = false,
) {
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!comment) throw new ApiError(404, "Comment was not found.", "COMMENT_NOT_FOUND");
  if (comment.authorId !== userId && !isAdmin) {
    throw new ApiError(403, "You cannot edit this comment.", "FORBIDDEN");
  }

  return prisma.comment.update({
    where: { id: commentId },
    data: { content },
    include: { author: { select: commentAuthorSelect } },
  });
}

export async function deleteComment(
  commentId: string,
  userId: string,
  isAdmin = false,
): Promise<void> {
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!comment) throw new ApiError(404, "Comment was not found.", "COMMENT_NOT_FOUND");
  if (comment.authorId !== userId && !isAdmin) {
    throw new ApiError(403, "You cannot delete this comment.", "FORBIDDEN");
  }

  const now = new Date();
  await prisma.$transaction([
    prisma.comment.updateMany({
      where: { parentId: commentId, deletedAt: null },
      data: { deletedAt: now },
    }),
    prisma.comment.update({ where: { id: commentId }, data: { deletedAt: now } }),
  ]);
}

export async function likeComment(commentId: string, userId: string): Promise<void> {
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!comment) throw new ApiError(404, "Comment was not found.", "COMMENT_NOT_FOUND");

  const existingLike = await prisma.commentLike.findUnique({
    where: { commentId_userId: { commentId, userId } },
    select: { id: true },
  });

  await prisma.commentLike.upsert({
    where: { commentId_userId: { commentId, userId } },
    create: { commentId, userId },
    update: {},
  });

  if (!existingLike && comment.authorId !== userId) {
    await createNotification({
      recipientId: comment.authorId,
      actorId: userId,
      type: "COMMENT_LIKE",
      entityId: commentId,
    });
  }
}

export async function unlikeComment(commentId: string, userId: string): Promise<void> {
  await prisma.commentLike.deleteMany({ where: { commentId, userId } });
}


export async function resharePost(
  postId: string,
  authorId: string,
  caption: string,
) {
  const original = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: {
      id: true,
      authorId: true,
      reshareOfId: true,
      originalPost: { select: { authorId: true } },
    },
  });
  if (!original) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");

  const originalPostId = original.reshareOfId ?? original.id;
  const reshare = await prisma.post.create({
    data: {
      authorId,
      content: caption,
      reshareOfId: originalPostId,
    },
    include: {
      author: { select: authorSelect },
      originalPost: {
        include: { author: { select: authorSelect } },
      },
    },
  });

  const notificationRecipient = original.originalPost?.authorId ?? original.authorId;
  if (notificationRecipient !== authorId) {
    await createNotification({
      recipientId: notificationRecipient,
      actorId: authorId,
      type: "POST_RESHARE",
      entityId: originalPostId,
    });
  }

  const { originalPost, ...resharedPost } = reshare;
  return { ...resharedPost, reshareOf: originalPost };
}

export async function reportComment(
  commentId: string,
  reporterId: string,
  reason: "SPAM" | "ABUSE" | "HARASSMENT" | "HATE_SPEECH" | "MISINFORMATION" | "OTHER",
  details?: string,
): Promise<void> {
  const comment = await prisma.comment.findFirst({
    where: { id: commentId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!comment) throw new ApiError(404, "Comment was not found.", "COMMENT_NOT_FOUND");
  if (comment.authorId === reporterId) {
    throw new ApiError(400, "You cannot report your own comment.");
  }

  try {
    await prisma.contentReport.create({
      data: { commentId, reporterId, reason, details },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new ApiError(409, "You have already reported this comment.", "DUPLICATE_REPORT");
    }
    throw error;
  }
}


export async function reportPost(
  postId: string,
  reporterId: string,
  reason: "SPAM" | "ABUSE" | "HARASSMENT" | "HATE_SPEECH" | "MISINFORMATION" | "OTHER",
  details?: string,
): Promise<void> {
  const post = await prisma.post.findFirst({
    where: { id: postId, deletedAt: null },
    select: { id: true, authorId: true },
  });
  if (!post) throw new ApiError(404, "Post was not found.", "POST_NOT_FOUND");
  if (post.authorId === reporterId) {
    throw new ApiError(400, "You cannot report your own post.");
  }

  try {
    await prisma.contentReport.create({
      data: { postId, reporterId, reason, details },
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new ApiError(409, "You have already reported this post.", "DUPLICATE_REPORT");
    }
    throw error;
  }
}
