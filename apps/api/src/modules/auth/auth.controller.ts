import type { Request, Response } from "express";

import { env } from "../../config/env.ts";
import { ApiError } from "../../lib/api-error.ts";
import * as authService from "./auth.service.ts";

function sessionMeta(req: Request) {
  return {
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  };
}

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(env.refreshCookieName, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: "/api/v1/auth",
    maxAge: env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(env.refreshCookieName, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    path: "/api/v1/auth",
  });
}

function sendSession(res: Response, session: authService.SessionResult) {
  setRefreshCookie(res, session.refreshToken);
  return res.json({
    success: true,
    message: "Authentication successful.",
    data: {
      user: session.user,
      accessToken: session.accessToken,
      tokenType: "Bearer",
      expiresIn: env.accessTokenTtlSeconds,
    },
  });
}

export async function register(req: Request, res: Response): Promise<Response> {
  const session = await authService.register(req.body, sessionMeta(req));
  setRefreshCookie(res, session.refreshToken);
  return res.status(201).json({
    success: true,
    message: "Account created successfully.",
    data: {
      user: session.user,
      accessToken: session.accessToken,
      tokenType: "Bearer",
      expiresIn: env.accessTokenTtlSeconds,
    },
  });
}

export async function login(req: Request, res: Response): Promise<Response> {
  const session = await authService.login(req.body, sessionMeta(req));
  return sendSession(res, session);
}

export async function refresh(req: Request, res: Response): Promise<Response> {
  const rawToken = req.cookies?.[env.refreshCookieName] as string | undefined;
  const session = await authService.rotateRefreshToken(rawToken, sessionMeta(req));
  return sendSession(res, session);
}

export async function logout(req: Request, res: Response): Promise<Response> {
  const rawToken = req.cookies?.[env.refreshCookieName] as string | undefined;
  await authService.logout(rawToken);
  clearRefreshCookie(res);
  return res.status(200).json({
    success: true,
    message: "You have been signed out.",
  });
}

export async function logoutAll(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  await authService.logoutAll(req.userId);
  clearRefreshCookie(res);
  return res.status(200).json({
    success: true,
    message: "All sessions have been signed out.",
  });
}

export async function forgotPassword(req: Request, res: Response): Promise<Response> {
  await authService.requestPasswordReset(req.body.email);
  return res.status(202).json({
    success: true,
    message: "If an account exists for that email, password reset instructions will be sent.",
  });
}

export async function resetPassword(req: Request, res: Response): Promise<Response> {
  await authService.resetPassword(req.body.token, req.body.password);
  clearRefreshCookie(res);
  return res.status(200).json({
    success: true,
    message: "Your password has been updated. Please sign in again.",
  });
}

export async function changePassword(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  await authService.changePassword(
    req.userId,
    req.body.currentPassword,
    req.body.newPassword,
  );
  clearRefreshCookie(res);
  return res.status(200).json({
    success: true,
    message: "Password updated. Please sign in again on your devices.",
  });
}

export async function me(req: Request, res: Response): Promise<Response> {
  if (!req.userId) throw new ApiError(401, "Authentication is required.");
  const user = await authService.getSafeUser(req.userId);
  return res.json({ success: true, data: { user } });
}
