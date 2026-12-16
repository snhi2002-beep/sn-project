import { randomUUID } from "node:crypto";

import { env } from "../../config/env.ts";
import { ApiError } from "../../lib/api-error.ts";
import { sendPasswordResetEmail } from "../../lib/email.ts";
import { hashPassword, verifyPassword } from "../../lib/password.ts";
import { prisma } from "../../lib/prisma.ts";
import {
  createAccessToken,
  createOpaqueToken,
  hashOpaqueToken,
} from "../../lib/tokens.ts";
import type { LoginInput, RegisterInput } from "./auth.schemas.ts";

const publicUserSelect = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  headline: true,
  bio: true,
  location: true,
  avatarUrl: true,
  emailVerifiedAt: true,
  createdAt: true,
} as const;

type PublicUser = {
  id: string;
  fullName: string;
  email: string;
  role: "USER" | "ADMIN";
  headline: string | null;
  bio: string | null;
  location: string | null;
  avatarUrl: string | null;
  emailVerifiedAt: Date | null;
  createdAt: Date;
};

export type SessionMeta = {
  ipAddress?: string;
  userAgent?: string;
};

export type SessionResult = {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
};

function refreshExpiry(): Date {
  return new Date(Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
}

async function createSession(
  user: PublicUser,
  meta: SessionMeta,
  familyId = randomUUID(),
): Promise<SessionResult> {
  const currentUser = await prisma.user.findFirst({
    where: { id: user.id, deletedAt: null },
    select: { role: true, tokenVersion: true },
  });
  if (!currentUser) {
    throw new ApiError(404, "User account was not found.", "USER_NOT_FOUND");
  }

  const refreshToken = createOpaqueToken();

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      familyId,
      tokenHash: hashOpaqueToken(refreshToken),
      expiresAt: refreshExpiry(),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent?.slice(0, 512),
    },
  });

  return {
    user,
    accessToken: await createAccessToken({
      userId: user.id,
      role: currentUser.role,
      tokenVersion: currentUser.tokenVersion,
    }),
    refreshToken,
  };
}

export async function register(
  input: RegisterInput,
  meta: SessionMeta,
): Promise<SessionResult> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existing) {
    throw new ApiError(409, "An account with this email already exists.", "EMAIL_ALREADY_EXISTS");
  }

  const passwordHash = await hashPassword(input.password);
  let user: PublicUser;

  try {
    user = await prisma.user.create({
      data: {
        fullName: input.fullName,
        email: input.email,
        passwordHash,
      },
      select: publicUserSelect,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      throw new ApiError(409, "An account with this email already exists.", "EMAIL_ALREADY_EXISTS");
    }
    throw error;
  }

  return createSession(user, meta);
}

export async function login(
  input: LoginInput,
  meta: SessionMeta,
): Promise<SessionResult> {
  const user = await prisma.user.findFirst({
    where: { email: input.email, deletedAt: null },
    select: { ...publicUserSelect, passwordHash: true },
  });

  if (!user || !(await verifyPassword(user.passwordHash, input.password))) {
    throw new ApiError(401, "Email or password is incorrect.", "INVALID_CREDENTIALS");
  }

  const { passwordHash: _passwordHash, ...safeUser } = user;
  return createSession(safeUser, meta);
}

export async function rotateRefreshToken(
  rawToken: string | undefined,
  meta: SessionMeta,
): Promise<SessionResult> {
  if (!rawToken) {
    throw new ApiError(401, "A refresh session is required.", "REFRESH_TOKEN_MISSING");
  }

  const tokenHash = hashOpaqueToken(rawToken);
  const stored = await prisma.refreshToken.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: { ...publicUserSelect, deletedAt: true, tokenVersion: true },
      },
    },
  });

  if (!stored) {
    throw new ApiError(401, "Your session is invalid or has expired.", "INVALID_REFRESH_TOKEN");
  }

  const now = new Date();

  if (stored.revokedAt) {
    await prisma.$transaction([
      prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.user.updateMany({
        where: { id: stored.userId },
        data: { tokenVersion: { increment: 1 } },
      }),
    ]);
    throw new ApiError(401, "Session reuse was detected. Please sign in again.", "REFRESH_TOKEN_REUSE");
  }

  if (stored.expiresAt <= now || stored.user.deletedAt) {
    await prisma.refreshToken.updateMany({
      where: { id: stored.id, revokedAt: null },
      data: { revokedAt: now },
    });
    throw new ApiError(401, "Your session is invalid or has expired.", "INVALID_REFRESH_TOKEN");
  }

  const nextToken = createOpaqueToken();
  const rotated = await prisma.$transaction(async (tx) => {
    const revoked = await tx.refreshToken.updateMany({
      where: {
        id: stored.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });

    if (revoked.count !== 1) return false;

    await tx.refreshToken.create({
      data: {
        userId: stored.userId,
        familyId: stored.familyId,
        tokenHash: hashOpaqueToken(nextToken),
        expiresAt: refreshExpiry(),
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent?.slice(0, 512),
      },
    });
    return true;
  });

  if (!rotated) {
    await prisma.$transaction([
      prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: now },
      }),
      prisma.user.updateMany({
        where: { id: stored.userId },
        data: { tokenVersion: { increment: 1 } },
      }),
    ]);
    throw new ApiError(401, "Session reuse was detected. Please sign in again.", "REFRESH_TOKEN_REUSE");
  }

  return {
    user: (({ deletedAt: _deletedAt, tokenVersion: _tokenVersion, ...safeUser }) => safeUser)(stored.user),
    accessToken: await createAccessToken({
      userId: stored.user.id,
      role: stored.user.role,
      tokenVersion: stored.user.tokenVersion,
    }),
    refreshToken: nextToken,
  };
}

export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;

  await prisma.refreshToken.updateMany({
    where: { tokenHash: hashOpaqueToken(rawToken), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function logoutAll(userId: string): Promise<void> {
  const now = new Date();
  await prisma.$transaction([
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
    prisma.user.update({
      where: { id: userId },
      data: { tokenVersion: { increment: 1 } },
    }),
  ]);
}

export async function requestPasswordReset(email: string): Promise<void> {
  const user = await prisma.user.findFirst({
    where: { email, deletedAt: null },
    select: { id: true, email: true },
  });

  // Deliberately return the same response whether or not an account exists.
  if (!user) return;

  const rawToken = createOpaqueToken();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

  await prisma.$transaction([
    prisma.passwordResetToken.deleteMany({
      where: { userId: user.id, usedAt: null },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashOpaqueToken(rawToken),
        expiresAt,
      },
    }),
  ]);

  const resetUrl = new URL("/reset-password", env.frontendUrl);
  resetUrl.searchParams.set("token", rawToken);

  try {
    await sendPasswordResetEmail({
      to: user.email,
      resetUrl: resetUrl.toString(),
      expiresInMinutes: 30,
    });
  } catch (error) {
    console.error("[auth:password-reset-email]", error);
    // Do not leak account existence or mail-system state to the caller.
  }
}

export async function resetPassword(token: string, password: string): Promise<void> {
  const tokenHash = hashOpaqueToken(token);
  const now = new Date();
  const newPasswordHash = await hashPassword(password);

  const result = await prisma.$transaction(async (tx) => {
    const reset = await tx.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true, usedAt: true },
    });

    if (!reset || reset.usedAt || reset.expiresAt <= now) return false;

    const used = await tx.passwordResetToken.updateMany({
      where: { id: reset.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });

    if (used.count !== 1) return false;

    await tx.user.update({
      where: { id: reset.userId },
      data: {
        passwordHash: newPasswordHash,
        tokenVersion: { increment: 1 },
      },
    });

    await tx.refreshToken.updateMany({
      where: { userId: reset.userId, revokedAt: null },
      data: { revokedAt: now },
    });

    await tx.passwordResetToken.updateMany({
      where: { userId: reset.userId, usedAt: null },
      data: { usedAt: now },
    });

    return true;
  });

  if (!result) {
    throw new ApiError(400, "This password reset link is invalid or has expired.", "INVALID_RESET_TOKEN");
  }
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });

  if (!user || !(await verifyPassword(user.passwordHash, currentPassword))) {
    throw new ApiError(400, "Current password is incorrect.", "CURRENT_PASSWORD_INVALID");
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: await hashPassword(newPassword),
        tokenVersion: { increment: 1 },
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
}

export async function getSafeUser(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: publicUserSelect,
  });

  if (!user) throw new ApiError(404, "User account was not found.", "USER_NOT_FOUND");
  return user;
}
