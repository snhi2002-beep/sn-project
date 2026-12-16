import { createApp } from "./app.ts";

/**
 * Backwards-compatible export for code using the original createServer name.
 */
export const createServer = createApp;

export { createApp };
