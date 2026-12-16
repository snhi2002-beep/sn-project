import nodemailer from "nodemailer";

import { env } from "../config/env.ts";

type ResetEmail = { to: string; resetUrl: string; expiresInMinutes: number };
let transporter: nodemailer.Transporter | undefined;

function getTransporter(): nodemailer.Transporter | null {
  if (!env.smtpHost) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      // Port 587 uses STARTTLS. Refuse to send credentials over plaintext.
      requireTLS: !env.smtpSecure,
      ...(env.smtpUser && env.smtpPass
        ? { auth: { user: env.smtpUser, pass: env.smtpPass } }
        : {}),
    });
  }
  return transporter;
}

export async function sendPasswordResetEmail(input: ResetEmail): Promise<void> {
  const transport = getTransporter();
  if (!transport) {
    if (!env.isProduction) {
      console.info("[mail:development] Password reset URL:", input.resetUrl);
      return;
    }
    throw new Error("SMTP is not configured. Password reset email cannot be sent.");
  }

  await transport.sendMail({
    from: env.mailFrom,
    to: input.to,
    subject: "Reset your Workbench password",
    text: [
      "We received a request to reset your Workbench password.",
      "",
      `Open this link within ${input.expiresInMinutes} minutes:`,
      input.resetUrl,
      "",
      "If you did not request this, you can ignore this email.",
    ].join("\\n"),
    html: `
      <div style="font-family:Arial,sans-serif;line-height:1.6;color:#1c2430">
        <h2 style="color:#14263f">Reset your Workbench password</h2>
        <p>We received a request to reset your Workbench password.</p>
        <p><a href="${input.resetUrl}" style="background:#bd4b06;color:white;padding:10px 16px;border-radius:6px;text-decoration:none">Reset password</a></p>
        <p>This link expires in ${input.expiresInMinutes} minutes.</p>
        <p>If you did not request this, you can ignore this email.</p>
      </div>
    `,
  });
}
