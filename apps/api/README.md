# Workbench API

A small Express 5 API written in TypeScript and managed by the repository's pnpm/Turborepo workspace.

## Requirements

- Node.js 24.21 or newer
- pnpm 12.4.2

## Install dependencies

Run from the repository root:

```bash
pnpm install
```

## Configure environment

Copy `.env.example` to `.env` inside `apps/api` and adjust the values when needed.

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3001` | HTTP port |
| `NODE_ENV` | `development` | Runtime environment |
| `CORS_ORIGIN` | `http://localhost:5173` | Comma-separated allowed frontend origins |

Do not commit your real `.env` file.

## Run locally

From the repository root:

```bash
pnpm --filter api dev
```

The API uses Node.js native TypeScript support and restarts when source files change.

## Available endpoints

| Method | Endpoint | Description |
| --- | --- | --- |
| GET | `/` | API information |
| GET | `/api/v1` | Versioned API information |
| GET | `/api/v1/health` | Health check |
| GET | `/api/v1/hello/:name` | Example route |
| GET | `/status` | Legacy health endpoint |
| GET | `/message/:name` | Legacy greeting endpoint |

Example:

```bash
curl http://localhost:3001/api/v1/health
```

## Build and run

```bash
pnpm --filter api build
pnpm --filter api start
```

## Run tests

```bash
pnpm --filter api test
```

## Source structure

```text
src/
├── config/
│   └── env.ts
├── middleware/
│   ├── error-handler.middleware.ts
│   └── not-found.middleware.ts
├── routes/
│   └── api.routes.ts
├── __tests__/
│   └── server.test.ts
├── app.ts
├── index.ts
└── server.ts
```

- `app.ts` configures Express and exports an app factory for tests.
- `index.ts` starts the HTTP server and handles shutdown signals.
- Routes are grouped under `/api/v1`.
- Middleware handles unknown routes and request errors.

This starter does not yet include authentication, a database, or persistent messaging.
