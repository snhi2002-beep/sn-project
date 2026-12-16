# Workbench API

Express 5 API for the Workbench application, integrated with the React Router frontend in `apps/web`. It uses TypeScript, PostgreSQL, Prisma ORM 7, Argon2id, JWT access tokens, rotating refresh tokens, Socket.IO, and Gmail SMTP email.

The frontend calls this API at `VITE_API_BASE_URL` (default: `http://localhost:3001/api/v1`). The browser sends requests with credentials, keeps access tokens in memory, and uses the API's HttpOnly refresh cookie. See [the web setup guide](../web/README.md) for the full local integration workflow.

## Runtime requirements

- Node.js 24.21 or newer (24.22.1 is used in the API Dockerfile)
- pnpm 12.4.2
- Docker Desktop (for local PostgreSQL)
- A Google account with 2-Step Verification enabled and a generated App Password for SMTP

## 1. Start local infrastructure

Run this from the repository root:

```powershell
docker compose -f docker-compose.dev.yml up -d
```

This starts PostgreSQL at `localhost:5432`. PostgreSQL data is persisted in the `workbench_postgres_data` Docker volume. Email is sent through Gmail SMTP directly by the API; no local mail container is needed.

## 2. Install dependencies

From the repository root:

```powershell
pnpm install
```

This refreshes `pnpm-lock.yaml` for the new Prisma and API dependencies. Commit the updated lockfile before using frozen-lockfile CI or deployments.

## 3. Configure the API

Copy the example environment file:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
```

Configure the Gmail values in `apps/api/.env` before testing password recovery:

```dotenv
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-full-gmail-address@gmail.com
SMTP_PASS=your-16-character-google-app-password
MAIL_FROM=Workbench <your-full-gmail-address@gmail.com>
```

`SMTP_USER` and the address in `MAIL_FROM` should be the same Google account. Use the Google App Password, not your normal Google account password. To create one, enable 2-Step Verification, then open [Google App Passwords](https://myaccount.google.com/apppasswords) and generate a password for this API. Paste the 16-character value into `SMTP_PASS` (without spaces).

For production, also provide a strong random `JWT_ACCESS_SECRET`, a private PostgreSQL connection string, an HTTPS frontend URL, secure cookie settings, and real SMTP credentials. Do not commit `.env` or the App Password.

## 4. Generate Prisma Client and apply migrations

```powershell
pnpm --filter api prisma:generate
pnpm --filter api db:migrate:deploy
```

For schema development, create a migration with:

```powershell
pnpm --filter api db:migrate:dev --name describe_your_change
```

Open Prisma Studio:

```powershell
pnpm --filter api db:studio
```

## 5. Run the API

```powershell
pnpm --filter api dev
```

The API listens on `http://localhost:3001`.

Health check:

```text
GET http://localhost:3001/api/v1/health
```

## 6. Build and test

```powershell
pnpm --filter api build
pnpm --filter api lint
pnpm --filter api test
```

The integration tests use the configured PostgreSQL database. Use a dedicated test database, not production data.

## API overview

All versioned endpoints are mounted below `/api/v1`. Protected endpoints require:

```http
Authorization: Bearer <access-token>
```

The refresh token is set only in the `HttpOnly` cookie named by `REFRESH_COOKIE_NAME`. The browser client must send credentials for refresh/logout requests.

### Authentication

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Create account and session |
| POST | `/auth/login` | Sign in |
| POST | `/auth/refresh` | Rotate refresh token and issue access token |
| POST | `/auth/logout` | Revoke current refresh token |
| POST | `/auth/logout-all` | Revoke all user sessions |
| GET | `/auth/me` | Current user |
| POST | `/auth/forgot-password` | Request reset email |
| POST | `/auth/reset-password` | Consume one-time reset token |
| POST | `/auth/change-password` | Change password while signed in |

Registration body:

```json
{
  "fullName": "Alex Rivera",
  "email": "alex@example.com",
  "password": "a-long-password"
}
```

Forgot-password requests always return a generic success response so the API does not disclose whether an email is registered. Reset tokens are stored as SHA-256 hashes and expire after 30 minutes. Password-reset emails are delivered through the configured Gmail SMTP account. Keep its App Password only in the local `.env` file or your deployment secret manager.

### Profiles and connections

| Method | Endpoint | Purpose |
| --- | --- | --- |
| PATCH | `/users/me` | Update current profile |
| GET | `/users/me/stats` | Posts, profile views, impressions, followers, following |
| GET | `/users/suggestions` | Suggested accounts |
| GET | `/users/:userId` | Public profile |
| GET | `/users/:userId/posts` | A user's posts |
| GET | `/users/:userId/followers` | Followers |
| GET | `/users/:userId/following` | Following |
| GET | `/users/:userId/presence` | Online state for accounts you follow |
| POST | `/users/:userId/follow` | Follow |
| DELETE | `/users/:userId/follow` | Unfollow |

### Feed and comments

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/posts` | Cursor-paginated feed; optional `q` |
| POST | `/posts` | Publish a post |
| GET | `/posts/:postId` | Read a post |
| PATCH | `/posts/:postId` | Edit own post (admin may moderate) |
| DELETE | `/posts/:postId` | Soft-delete own post (admin may moderate) |
| POST | `/posts/:postId/like` | Like |
| DELETE | `/posts/:postId/like` | Unlike |
| POST | `/posts/:postId/view` | Record a unique-user view count |
| POST | `/posts/:postId/reshare` | Reshare a post with an optional caption |
| POST | `/posts/:postId/report` | Report a post for moderation |
| GET | `/posts/:postId/comments` | Read comments and replies |
| POST | `/posts/:postId/comments` | Add comment or reply |
| PATCH | `/posts/comments/:commentId` | Edit own comment |
| DELETE | `/posts/comments/:commentId` | Delete own comment and replies |
| POST | `/posts/comments/:commentId/like` | Like comment |
| DELETE | `/posts/comments/:commentId/like` | Unlike comment |
| POST | `/posts/comments/:commentId/report` | Report a comment for moderation |

Post body:

```json
{
  "content": "A useful update for the Workbench community #engineering"
}
```

Comment body:

```json
{
  "content": "Great point.",
  "parentId": null
}
```

Only one reply level is currently allowed: replies must reference a top-level comment.

### Search and notifications

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/search?q=design` | Search people and posts |
| GET | `/search/trending` | Popular tags and posts |
| GET | `/notifications` | Notifications and unread count |
| PATCH | `/notifications/read-all` | Mark all read |
| PATCH | `/notifications/:notificationId/read` | Mark one read |

### Messaging

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/conversations` | List conversations and unread counts |
| POST | `/conversations` | Create or find a direct conversation |
| GET | `/conversations/:conversationId` | Conversation details |
| GET | `/conversations/:conversationId/messages` | Cursor-paginated history |
| POST | `/conversations/:conversationId/messages` | Send message |
| POST | `/conversations/:conversationId/read` | Update read state |
| PATCH | `/messages/:messageId` | Edit own message |
| DELETE | `/messages/:messageId` | Soft-delete own message |

Create direct conversation:

```json
{
  "participantId": "a-user-uuid"
}
```

Socket.IO uses the same short-lived access token. Connect with `auth: { accessToken }` and the configured `SOCKET_PATH`.

| Event | Direction | Purpose |
| --- | --- | --- |
| `presence:check` | client → server | Check online state for followed accounts |
| `presence:update` | server → user | Followed account became online/offline |
| `conversation:join` | client → server | Join after server checks membership |
| `conversation:leave` | client → server | Leave room |
| `message:send` | client → server | Send through the same message service |
| `message:new` | server → room | New persisted message |
| `message:updated` | server → room | Edited message |
| `message:deleted` | server → room | Deleted message |
| `message:read` | client ↔ server | Read receipt |
| `typing:start` | client ↔ room | Typing indicator |
| `typing:stop` | client ↔ room | Stop typing indicator |
| `notification:new` | server → user | New notification |

Presence is held in memory per API process; use a shared presence adapter such as Redis before running multiple API instances. The REST API remains available if a client does not use Socket.IO.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Runtime mode |
| `PORT`, `HOST` | HTTP listener |
| `FRONTEND_URL` | Password reset link origin |
| `CORS_ORIGINS` | Comma-separated allowed origins |
| `DATABASE_URL` | PostgreSQL connection string |
| `DATABASE_POOL_MAX` | PostgreSQL pool size |
| `JWT_ACCESS_SECRET` | HMAC signing secret (32+ random characters) |
| `JWT_ISSUER` | JWT issuer claim |
| `ACCESS_TOKEN_TTL_SECONDS` | Access token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | Refresh session lifetime |
| `REFRESH_COOKIE_NAME` | HttpOnly cookie name |
| `COOKIE_SECURE` | Secure cookie flag |
| `COOKIE_SAME_SITE` | Cookie SameSite policy |
| `SMTP_HOST`, `SMTP_PORT` | SMTP server (`smtp.gmail.com`, port `587`) |
| `SMTP_USER` | Full Gmail address used to authenticate |
| `SMTP_PASS` | Google App Password (not the normal account password) |
| `SMTP_SECURE` | Implicit TLS setting (`false` for port `587` with STARTTLS) |
| `MAIL_FROM` | Sender identity; use the authenticated Gmail address |
| `SOCKET_PATH` | Socket.IO endpoint |
| `AUTH_RATE_LIMIT_MAX` | Auth attempts per 15-minute window |

## Security notes

- Passwords are hashed with Argon2id.
- Access tokens are short-lived and signed with HS256.
- Refresh tokens are random opaque values stored as hashes, rotated on refresh, and revoked on logout.
- Refresh-token reuse revokes the token family.
- Password-reset tokens are one-time, hashed at rest, and time-limited.
- Cookies are HttpOnly and configured with Secure/SameSite settings.
- Input is validated with Zod; JSON request bodies are limited to 1 MiB.
- Helmet, CORS allowlisting, request IDs, error envelopes, and rate limits are enabled.
- Socket.IO authenticates the access token and checks membership before conversation room joins and message actions.

Before production, set real secrets and SMTP, use HTTPS, configure reverse-proxy trust correctly, use a shared rate-limit store across instances, and add operational monitoring/backups for PostgreSQL.


### Administration

Admin routes require an authenticated user whose database role is `ADMIN`.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/admin/overview` | Platform totals |
| GET | `/admin/reports` | Paginated content reports; optional `status` filter |
| PATCH | `/admin/reports/:reportId` | Set report status |

For a new local development database, register a user normally, then promote that account using Prisma Studio or a database administrator:

```sql
UPDATE users
SET role = 'ADMIN'
WHERE email = 'admin@example.com';
```

A regular user cannot change their own role through the API.

### Test modes

The default suite tests HTTP routing, validation, CORS and error handling. It also checks the PostgreSQL health endpoint, so start the development database first.

The opt-in integration suite creates temporary users and exercises posts, comments, reports, follows, notifications, conversations, read state and session invalidation:

```powershell
$env:RUN_DB_TESTS = "true"
pnpm --filter api test
```

Use a dedicated test database; the suite removes its test users when it finishes.


For multiple API instances, configure a shared rate-limit store, a Socket.IO Redis adapter, and a shared online-presence store. The current local Socket.IO presence registry is in-memory and is intended for a single API instance.


## Frontend integration

The Workbench frontend is in `apps/web`. To run the integrated application locally:

1. From the repository root, install dependencies and start PostgreSQL with Docker Compose.
2. Copy `apps/api/.env.example` to `apps/api/.env` and `apps/web/.env.example` to `apps/web/.env`.
3. Keep `FRONTEND_URL=http://localhost:5173` and `CORS_ORIGINS=http://localhost:5173` in the API environment for local development.
4. Configure Gmail SMTP in `apps/api/.env` if password-reset delivery is required.
5. Run `pnpm --filter api prisma:generate` and `pnpm --filter api db:migrate:deploy` from the repository root.
6. Start the API with `pnpm --filter api dev` and the frontend in a second terminal with `pnpm --filter web dev`.

The frontend API origin is configured using `VITE_API_BASE_URL=http://localhost:3001/api/v1`. This is a browser-visible URL and must not contain secrets. For production, use HTTPS, set the deployed frontend origin in `CORS_ORIGINS`, configure the correct `FRONTEND_URL`, and use secure cookie settings. The browser client expects cross-origin credentialed requests to be permitted by the API CORS configuration.

The browser integration includes account sessions, password recovery, a public read-only chronological feed, authenticated post creation, likes, comments/replies, reshares, follows, profile management, notifications, and direct messaging. `GET /api/v1/posts` is publicly readable; write actions and personalized interactions remain authenticated. The Socket.IO client uses the same API origin and access token for realtime events.
