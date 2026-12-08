# formdrop-api

Backend for Formdrop, a form service for static sites. HTML forms post to `/f/:hashid`. The API stores each submission, emails the form owner, and serves the dashboard's REST API.

The dashboard lives in a separate repo, `formdrop-web`.

## Stack

Node 22.13+ with TypeScript, Express 5, SQLite through the built-in `node:sqlite` (no native build step), zod for env and request validation, pino for logs, nodemailer for email, and vitest with supertest for tests.

## Getting started

```bash
cp .env.example .env
pnpm install
pnpm dev
```

The server listens on `PORT` (default 4000). It applies pending migrations on boot. You can also apply them on their own with `pnpm migrate`.

| Script | What it does |
| --- | --- |
| `pnpm dev` | Start with file watching and pretty logs |
| `pnpm build` / `pnpm start` | Compile to `dist/` and run the compiled server |
| `pnpm test` | Run the test suite against an in-memory database |
| `pnpm typecheck` / `pnpm lint` | `tsc --noEmit` and ESLint |

## Configuration

Settings come from environment variables, which are validated at startup; the process exits if any is invalid. `.env.example` documents each one. These matter most in production:

- `JWT_SECRET` is required, at least 32 characters.
- `APP_URL` is the dashboard origin. It's used for links in emails and the `/thanks` redirect.
- `PUBLIC_URL` is this API's public origin.
- `CORS_ORIGINS` lists origins allowed to call `/api` with credentials. It defaults to `APP_URL`.
- `SMTP_URL` enables real email. Without it, emails are written to the log.
- `TRUST_PROXY` must match your proxy setup, or rate limits and stored IPs will be wrong.
- If the dashboard and API are on different sites, set `COOKIE_SAMESITE=none` and serve both over HTTPS. Otherwise keep the default and proxy `/api` through the dashboard, which is what `formdrop-web` does.

## Layout

```
migrations/            numbered .sql files, applied in order and tracked in schema_migrations
src/
  config/env.ts        environment schema
  db/                  connection, query helpers, transactions, migration runner
  lib/                 logger, errors, mailer, crypto helpers
  middleware/          auth, rate limits, error handling
  emails/              notification and password-reset templates
  modules/
    auth/              register, login, refresh, logout, password reset and change
    users/             user repository
    forms/             form CRUD
    submissions/       listing, spam flag, delete, CSV export
    submit/            public POST /f/:hashid
  app.ts               Express app factory (used by tests)
  server.ts            boot, migrations, graceful shutdown, token cleanup
test/                  API tests
```

Each module is split into routes (HTTP), a service (rules), and a repository (SQL).

## API

Auth (`/api/auth`): `POST register`, `login`, `refresh`, `logout`, `forgot-password`, `reset-password`, and `change-password`, plus `GET/PATCH me`.

- Login and register return `{ user, accessToken }`. The access token lasts 15 minutes and goes in `Authorization: Bearer`.
- They also set an httpOnly refresh cookie, scoped to `/api/auth`.
- `/refresh` swaps the refresh cookie for a new one. A used refresh token stops working.
- Resetting or changing the password signs out every other session.

Forms (`/api/forms`, bearer token required): `GET /`, `POST /`, `GET/PATCH/DELETE /:hashid`, `GET /:hashid/submissions?page&pageSize&spam=0|1`, `PATCH/DELETE /:hashid/submissions/:id`, and `GET /:hashid/export` (CSV).

Errors use the shape `{ "error": "message", "details"?: { field: [messages] } }`. A validation failure returns 422.

### Public endpoint

`POST /f/:hashid` accepts urlencoded or JSON bodies from any origin.

| Field | Effect |
| --- | --- |
| `_replyto`, `email` | Reply-To on the notification email |
| `_subject` | Notification subject |
| `_next` | Redirect target after a browser submit (http/https only) |
| `_gotcha` | Honeypot. If filled, the submission is stored as spam and still gets a success response |

Requests with `Accept: application/json` or a JSON body get `{ ok, id, next }` back. Other requests get a 303 redirect to `_next`, then the form's default redirect, then `APP_URL/thanks`. A form can be limited to one domain, checked against Origin and Referer. Each IP can submit `SUBMIT_RATE_LIMIT_PER_MINUTE` times per minute per form.

## Health checks

`GET /health` is a liveness check. `GET /ready` also queries the database.

## Docker

```bash
docker build -t formdrop-api .
docker run -p 4000:4000 -v formdrop-data:/app/data -e JWT_SECRET=... -e APP_URL=... -e PUBLIC_URL=... formdrop-api
```

The SQLite database lives in the `/app/data` volume.

## Known limits

- `node:sqlite` is still marked experimental in Node 22. Moving to Postgres means rewriting `src/db` and the repository files.
- Rate limits are kept in memory, so they reset on restart and aren't shared between instances. Use a shared store such as Redis before scaling out.
- No file uploads, webhooks, billing, teams, or CAPTCHA.
