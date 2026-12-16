# Workbench Web

React Router 8 + React 19 frontend for Workbench. The web application uses the Express API in `apps/api`; it does not connect directly to PostgreSQL.

## Requirements

- Node.js 24.21 or newer
- pnpm 12.4.2
- Docker Desktop for local PostgreSQL
- A running Workbench API

## Configure the frontend

From the repository root, copy the example environment file:

```powershell
Copy-Item apps/web/.env.example apps/web/.env
```

The local configuration is:

```dotenv
VITE_API_BASE_URL=http://localhost:3001/api/v1
```

The API's `apps/api/.env` must allow the web origin. Check that these values are set:

```dotenv
FRONTEND_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173
COOKIE_SECURE=false
COOKIE_SAME_SITE=lax
```

For Gmail-based password recovery, configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `MAIL_FROM` in `apps/api/.env`. Use a Google App Password, not your normal Google account password. Do not commit either `.env` file.

For production, use HTTPS and set `COOKIE_SECURE=true`. Keep `COOKIE_SAME_SITE=lax` when the frontend and API share the same site. When they are on different sites, set `COOKIE_SAME_SITE=none`; the API requires `COOKIE_SECURE=true` with that setting. Make sure `CORS_ORIGINS` contains the exact deployed frontend origin, without a trailing slash.

## Install and migrate

Run these commands from the repository root (not from `apps/web`):

```powershell
pnpm install
docker compose -f docker-compose.dev.yml up -d
pnpm --filter api prisma:generate
pnpm --filter api db:migrate:deploy
```

The web package now depends on `socket.io-client`; `pnpm install` refreshes the root `pnpm-lock.yaml`. Commit that lockfile before running frozen-lockfile CI or deployment.

## Start development

Use two terminals, both opened at the repository root.

Terminal 1 — API:

```powershell
pnpm --filter api dev
```

Terminal 2 — web:

```powershell
pnpm --filter web dev
```

Open [http://localhost:5173](http://localhost:5173). The API health endpoint is [http://localhost:3001/api/v1/health](http://localhost:3001/api/v1/health).

## Integrated functionality

- Register and sign in using the API; the browser keeps the short-lived access token in memory.
- Refresh sessions through the API's HttpOnly refresh cookie. The refresh token itself is never read by frontend JavaScript.
- Sign out and sign out from all sessions.
- Request password recovery and submit one-time reset tokens. The API sends reset messages through configured Gmail SMTP.
- Browse the public feed without signing in; posts are loaded from PostgreSQL newest-first with cursor pagination (no frontend demo post data).
- Sign in from the button beside the feed search bar. Like, comment, reshare, follow, and messaging actions require an account.
- Create posts on the dedicated `/create-post` page; publishing uses the authenticated API.
- Follow suggested members and view server-backed account statistics.
- Edit the signed-in member's full name, headline, bio, location, and profile image URL.
- Read notifications, mark one/all as read, and receive new notifications over Socket.IO.
- Load direct conversation history, send messages, receive messages in realtime, and use typing indicators/read state over Socket.IO.

The current profile editor accepts a profile image URL; the API does not currently provide binary image upload. The web app does not currently include a separate admin dashboard or a public-profile detail page.

## Build and type-check

From the repository root:

```powershell
pnpm --filter web typecheck
pnpm --filter web build
```

Run the API checks separately:

```powershell
pnpm --filter api lint
pnpm --filter api test
```

Use the API README for database, Gmail SMTP, admin, migration, and test-database details.
