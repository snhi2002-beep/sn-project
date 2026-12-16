import { z } from "zod";

const normalizedEmail = z.string().trim().email().max(320).transform((value) => value.toLowerCase());

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    name: z.string().trim().min(2).max(100).optional(),
    email: normalizedEmail,
    password: z.string().min(8).max(128),
  })
  .transform(({ fullName, name, email, password }) => ({
    fullName: fullName ?? name ?? "",
    email,
    password,
  }))
  .refine((value) => value.fullName.length >= 2, {
    message: "Full name must contain at least 2 characters.",
    path: ["fullName"],
  });

export const loginSchema = z.object({
  email: normalizedEmail,
  password: z.string().min(1).max(128),
});

export const forgotPasswordSchema = z.object({
  email: normalizedEmail,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(8).max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(8).max(128),
  newPassword: z.string().min(8).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
