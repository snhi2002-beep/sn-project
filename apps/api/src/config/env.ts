import "dotenv/config";

const isProduction = process.env.NODE_ENV === "production";
const defaultDatabaseUrl =
  "postgresql://workbench:workbench_dev_password@localhost:5432/workbench?schema=public";
const developmentJwtSecret =
  "development-only-secret-change-before-deploying-workbench";

function readInteger(
  name: string,
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  if (!value) return fallback;
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < minimum || parsed > maximum) {
    throw new Error(`${name} must be an integer between ${minimum} and ${maximum}.`);
  }
  return parsed;
}

function readBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return ["true", "1", "yes"].includes(value.toLowerCase());
}

function readSameSite(value: string | undefined): "lax" | "strict" | "none" {
  const normalized = (value ?? "lax").toLowerCase();
  if (normalized === "lax" || normalized === "strict" || normalized === "none") {
    return normalized;
  }
  throw new Error("COOKIE_SAME_SITE must be lax, strict, or none.");
}

function readOrigins(value: string | undefined): string[] {
  const origins = (value ?? process.env.CORS_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length === 0) {
    throw new Error("CORS_ORIGINS must include at least one origin.");
  }

  return origins;
}

const jwtAccessSecret = process.env.JWT_ACCESS_SECRET ?? developmentJwtSecret;

if (isProduction && !process.env.CORS_ORIGINS) {
  throw new Error("CORS_ORIGINS must be explicitly configured in production.");
}

if (isProduction && !process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required in production.");
}

if (jwtAccessSecret.length < 32) {
  throw new Error("JWT_ACCESS_SECRET must contain at least 32 characters.");
}

if (
  isProduction &&
  (jwtAccessSecret === developmentJwtSecret ||
    jwtAccessSecret.startsWith("replace-this-with-"))
) {
  throw new Error("Set a unique JWT_ACCESS_SECRET before starting in production.");
}

const cookieSecure = readBoolean(process.env.COOKIE_SECURE, isProduction);
const cookieSameSite = readSameSite(process.env.COOKIE_SAME_SITE);

if (isProduction && !cookieSecure) {
  throw new Error("COOKIE_SECURE must be true in production.");
}

if (cookieSameSite === "none" && !cookieSecure) {
  throw new Error("COOKIE_SECURE must be true when COOKIE_SAME_SITE=none.");
}

const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:5173";

try {
  const parsedFrontendUrl = new URL(frontendUrl);
  if (isProduction && parsedFrontendUrl.protocol !== "https:") {
    throw new Error("FRONTEND_URL must use HTTPS in production.");
  }
} catch (error) {
  if (error instanceof Error && error.message.includes("HTTPS")) throw error;
  throw new Error("FRONTEND_URL must be a valid absolute URL.");
}

if (isProduction && !process.env.SMTP_HOST) {
  throw new Error("SMTP_HOST is required in production for password recovery emails.");
}

if (Boolean(process.env.SMTP_USER) !== Boolean(process.env.SMTP_PASS)) {
  throw new Error("SMTP_USER and SMTP_PASS must be configured together.");
}

if (isProduction && (!process.env.SMTP_USER || !process.env.SMTP_PASS)) {
  throw new Error("SMTP_USER and SMTP_PASS are required in production.");
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProduction,
  port: readInteger("PORT", process.env.PORT, 3001, 1, 65_535),
  host: process.env.HOST ?? "0.0.0.0",
  frontendUrl,
  corsOrigins: readOrigins(process.env.CORS_ORIGINS),
  databaseUrl: process.env.DATABASE_URL ?? defaultDatabaseUrl,
  databasePoolMax: readInteger("DATABASE_POOL_MAX", process.env.DATABASE_POOL_MAX, 10, 1, 100),
  jwtAccessSecret,
  jwtIssuer: process.env.JWT_ISSUER ?? "workbench-api",
  accessTokenTtlSeconds: readInteger("ACCESS_TOKEN_TTL_SECONDS", process.env.ACCESS_TOKEN_TTL_SECONDS, 900, 60, 3600),
  refreshTokenTtlDays: readInteger("REFRESH_TOKEN_TTL_DAYS", process.env.REFRESH_TOKEN_TTL_DAYS, 30, 1, 90),
  refreshCookieName: process.env.REFRESH_COOKIE_NAME ?? "workbench_refresh",
  cookieSecure,
  cookieSameSite,
  smtpHost: process.env.SMTP_HOST,
  smtpPort: readInteger("SMTP_PORT", process.env.SMTP_PORT, 587, 1, 65_535),
  smtpSecure: readBoolean(process.env.SMTP_SECURE, false),
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  mailFrom: process.env.MAIL_FROM ?? "Workbench <no-reply@workbench.local>",
  socketPath: process.env.SOCKET_PATH ?? "/socket.io",
  authRateLimitMax: readInteger("AUTH_RATE_LIMIT_MAX", process.env.AUTH_RATE_LIMIT_MAX, 12, 1, 100),
};
