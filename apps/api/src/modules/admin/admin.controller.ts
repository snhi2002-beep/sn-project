import type { Request, Response } from "express";

import { ApiError } from "../../lib/api-error.ts";
import { prisma } from "../../lib/prisma.ts";
import { listReportsSchema, updateReportSchema } from "./admin.schemas.ts";

export async function listReports(req: Request, res: Response): Promise<Response> {
  const query = listReportsSchema.parse(req.query);
  const rows = await prisma.contentReport.findMany({
    where: query.status ? { status: query.status } : {},
    take: query.limit + 1,
    ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    include: {
      reporter: {
        select: { id: true, fullName: true, email: true },
      },
      post: {
        select: {
          id: true,
          content: true,
          deletedAt: true,
          author: { select: { id: true, fullName: true } },
        },
      },
      comment: {
        select: {
          id: true,
          content: true,
          deletedAt: true,
          author: { select: { id: true, fullName: true } },
        },
      },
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

export async function updateReport(req: Request, res: Response): Promise<Response> {
  const input = updateReportSchema.parse(req.body);
  const report = await prisma.contentReport.update({
    where: { id: req.params.reportId },
    data: { status: input.status },
  });

  return res.json({
    success: true,
    message: "Report status updated.",
    data: { report },
  });
}

export async function getOverview(_req: Request, res: Response): Promise<Response> {
  const [userCount, postCount, openReports, messageCount] = await Promise.all([
    prisma.user.count({ where: { deletedAt: null } }),
    prisma.post.count({ where: { deletedAt: null } }),
    prisma.contentReport.count({ where: { status: { in: ["OPEN", "UNDER_REVIEW"] } } }),
    prisma.message.count({ where: { deletedAt: null } }),
  ]);

  return res.json({
    success: true,
    data: { userCount, postCount, openReports, messageCount },
  });
}

export async function closeOwnAccount(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");

  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({
      where: { id: req.userId },
      data: { deletedAt: now, tokenVersion: { increment: 1 } },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: req.userId, revokedAt: null },
      data: { revokedAt: now },
    }),
  ]);

  return res.json({
    success: true,
    message: "Your account has been deactivated.",
  });
}
