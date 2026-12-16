export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3001/api/v1"
).replace(/\/+$/, "");

export const API_ORIGIN = new URL(API_BASE_URL).origin;

export type ApiUser = {
  id: string;
  fullName: string;
  email?: string;
  role?: "USER" | "ADMIN";
  headline?: string | null;
  bio?: string | null;
  location?: string | null;
  avatarUrl?: string | null;
  emailVerifiedAt?: string | null;
  createdAt?: string;
};

export type SessionData = {
  user: ApiUser;
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
};

type ApiEnvelope<T> = {
  success: boolean;
  message?: string;
  data?: T;
  error?: {
    code?: string;
    details?: unknown;
    requestId?: string;
  };
};

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, status: number, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<SessionData> | null = null;
const tokenListeners = new Set<(token: string | null) => void>();

export function getAccessToken(): string | null {
  return accessToken;
}

export function setAccessToken(token: string | null): void {
  accessToken = token;
  for (const listener of tokenListeners) listener(token);
}

export function onAccessTokenChange(
  listener: (token: string | null) => void,
): () => void {
  tokenListeners.add(listener);
  return () => tokenListeners.delete(listener);
}

async function readEnvelope<T>(response: Response): Promise<ApiEnvelope<T>> {
  const text = await response.text();
  if (!text) return { success: response.ok };
  try {
    return JSON.parse(text) as ApiEnvelope<T>;
  } catch {
    throw new ApiError("The API returned an unreadable response.", response.status);
  }
}

/**
 * Refreshes the short-lived access token using the HttpOnly refresh cookie.
 * The refresh token is never exposed to JavaScript.
 */
export function refreshSession(): Promise<SessionData> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const response = await fetch(API_BASE_URL + "/auth/refresh", {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json" },
    });
    const envelope = await readEnvelope<SessionData>(response);
    const session = envelope.data;

    if (!response.ok || !session?.accessToken || !session.user) {
      setAccessToken(null);
      throw new ApiError(
        envelope.message ?? "Your session has expired. Please sign in again.",
        response.status,
        envelope.error?.code,
        envelope.error?.details,
      );
    }

    setAccessToken(session.accessToken);
    return session;
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

type ApiRequestOptions = Omit<RequestInit, "body"> & {
  body?: unknown;
  retryOnUnauthorized?: boolean;
};

/**
 * All API requests include credentials so the browser can send the HttpOnly
 * refresh cookie. Access tokens remain in memory and are sent as Bearer tokens.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiEnvelope<T>> {
  const { body, retryOnUnauthorized = true, headers: inputHeaders, ...init } = options;

  const send = () => {
    const headers = new Headers(inputHeaders);
    headers.set("Accept", "application/json");

    let requestBody: BodyInit | undefined;
    if (body !== undefined) {
      if (body instanceof FormData || typeof body === "string") {
        requestBody = body;
      } else {
        headers.set("Content-Type", "application/json");
        requestBody = JSON.stringify(body);
      }
    }

    if (accessToken) headers.set("Authorization", "Bearer " + accessToken);

    return fetch(API_BASE_URL + path, {
      ...init,
      body: requestBody,
      headers,
      credentials: "include",
    });
  };

  let response = await send();

  const isAuthRoute = path.startsWith("/auth/");
  if (response.status === 401 && retryOnUnauthorized && !isAuthRoute) {
    try {
      await refreshSession();
      response = await send();
    } catch {
      setAccessToken(null);
      throw new ApiError(
        "Your session has expired. Please sign in again.",
        401,
        "SESSION_EXPIRED",
      );
    }
  }

  const envelope = await readEnvelope<T>(response);
  if (!response.ok || envelope.success === false) {
    throw new ApiError(
      envelope.message ?? "The request could not be completed.",
      response.status,
      envelope.error?.code,
      envelope.error?.details,
    );
  }

  return envelope;
}

export async function apiData<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const envelope = await apiRequest<T>(path, options);
  return envelope.data as T;
}

export function apiQuery(
  values: Record<string, string | number | undefined>,
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && String(value).length > 0) {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? "?" + query : "";
}
