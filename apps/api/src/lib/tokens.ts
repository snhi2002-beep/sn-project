import { createHash, randomBytes } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

import { env } from "../config/env.ts";
import { ApiError } from "./api-error.ts";

const accessTokenSecret = new TextEncoder().encode(env.jwtAccessSecret);

export type AccessTokenClaims = {
  userId: string;
  role: "USER" | "ADMIN";
};

export function createOpaqueToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashOpaqueToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createAccessToken(user: AccessTokenClaims): Promise<string> {
  return new SignJWT({ role: user.role })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(user.userId)
    .setIssuer(env.jwtIssuer)
    .setIssuedAt()
    .setExpirationTime(`${env.accessTokenTtlSeconds}s`)
    .sign(accessTokenSecret);
}

export async function verifyAccessToken(token: string): Promise<AccessTokenClaims> {
  try {
    const { payload } = await jwtVerify(token, accessTokenSecret, {
      issuer: env.jwtIssuer,
      algorithms: ["HS256"],
    });

    if (!payload.sub || (payload.role !== "USER" && payload.role !== "ADMIN")) {
      throw new Error("Invalid access token claims.");
    }

    return { userId: payload.sub, role: payload.role };
  } catch {
    throw new ApiError(401, "Your session is invalid or has expired.", "INVALID_TOKEN");
  }
}
