# ERGON server - configuration and run guide

The FastAPI service lives in `server/`. This file lists every value the server reads, where it comes from, and how to run and verify it.

The Next.js client (`client/`) is wired to this API: `/api/*` is rewritten to FastAPI, signed-out visitors land on `/login`, and every workspace mutation goes through the server. The database starts empty: the first person to sign in through Elysiaa SSO becomes the Lead Developer.

## 1. Give me these values (put them in `server/.env`)

Never paste secrets into chat or commit them. Copy the template and fill it in locally:

```powershell
Copy-Item server\.env.example server\.env
```

Then edit `server/.env`. The file is already git-ignored.

### Required to start

| Variable | What to put | Where to get it |
|---|---|---|
| `DATABASE_URL` | Neon pooled connection string, e.g. `postgresql://user:pass@ep-xxx-pooler.region.aws.neon.tech/neondb?sslmode=require&channel_binding=require` | Neon dashboard -> Connect -> copy the **Pooled** connection string |
| `APP_SECRET` | A long random string used to sign the 10-minute login handshake cookie. Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"` | Generate locally; use a different value in production |
| `ZITADEL_ISSUER` | Elysiaa SSO (Zitadel) instance URL, no trailing slash, e.g. `https://abc123.zitadel.cloud` | Zitadel instance -> Settings -> Domain / Issuer |
| `ZITADEL_CLIENT_ID` | Client ID of the ERGON OIDC application | Zitadel project -> Applications -> your ERGON app |

### Elysiaa SSO application setup (Zitadel)

Create one OIDC application for ERGON (Web / PKCE, **no client secret**), then register these URIs exactly:

| Variable | Local value (default in the template) | Production value |
|---|---|---|
| `ZITADEL_REDIRECT_URI` | `http://localhost:3000/api/auth/callback` | `https://<your-domain>/api/auth/callback` |
| `ZITADEL_POST_LOGOUT_URI` | `http://localhost:3000/login` | `https://<your-domain>/login` |

Roles are **not** configured in Zitadel. The first person to sign in to an empty workspace becomes the **Lead Developer**; everyone else starts as a Developer. Invited people get a placeholder account that keeps its invited role when they first sign in with that email. A lead can change roles in Settings. The server enforces the same permission map as `client/lib/permissions.ts`.

Profile claims: the server reads `name` / `email` from the ID token, and when Zitadel issues an ID token with only the subject it fills them in from the OIDC `userinfo` endpoint using the access token (best effort; sign-in still succeeds if that call fails).

### Optional

| Variable | Default | What it does |
|---|---|---|
| `DATABASE_URL_DIRECT` | falls back to `DATABASE_URL` | Neon **direct** (non-pooled) string used only by Alembic migrations. Recommended, not required |
| `DB_SCHEMA` | `ergon` | Schema that owns every ERGON table. Keep `ergon`: the initial migration is written for it. Created by `alembic upgrade head` |
| `ENVIRONMENT` | `development` | `development` or `production` |
| `LOG_LEVEL` | `INFO` | Standard Python log level |
| `API_BASE_URL` | `http://localhost:8000` | Where this API listens; used for links/docs |
| `PUBLIC_BASE_URL` | `http://localhost:3000` | The Next.js origin: login redirects, email links |
| `APP_TIMEZONE` | `Asia/Kuala_Lumpur` | "Today" for plan due dates, timeline phases and streaks |
| `SESSION_COOKIE_NAME` | `ergon_session` | Must match the cookie checked in `client/proxy.ts` once wired |
| `SESSION_TTL_DAYS` | `30` | Rolling session lifetime; refreshes at half TTL |
| `COOKIE_SECURE` | `false` | `false` on `http://localhost`; **`true`** on any HTTPS deployment |
| `CORS_ORIGINS` | empty | Leave empty. The Next `/api` rewrite keeps everything same-origin |
| `RESEND_API_KEY` | empty | Empty = no mail leaves the machine; emails are rendered and recorded in `email_log` and the timeline Sent log |
| `EMAIL_FROM` | `ERGON <onboarding@resend.dev>` | Verified Resend sender for real email. `onboarding@resend.dev` only delivers to your own Resend account address |
| `EMAIL_REPLY_TO` | empty | Optional reply-to address |
| `EMAIL_OVERRIDE_TO` | empty | When set, **every** email is delivered to this one address (useful in dev/QA) |

Email is optional: with no `RESEND_API_KEY`, timeline phase emails and invites are still recorded and logged, just not delivered. When you want real sending, create a Resend API key, verify a sending domain, and fill `RESEND_API_KEY` and `EMAIL_FROM`.

### Client configuration (`client/.env.local`)

The client is already wired. Its local env file (copy of `client/.env.example`) holds:

```env
API_ORIGIN=http://localhost:8000
SESSION_COOKIE_NAME=ergon_session
```

- `next.config.ts` rewrites `afterFiles` `/api/:path*` to `${API_ORIGIN}/api/:path*`, so the browser only talks to `http://localhost:3000` and the session cookie stays same-origin.
- `client/proxy.ts` redirects signed-out visitors to `/login?next=...` (UX guard only; FastAPI enforces auth).
- `SESSION_COOKIE_NAME` in `client/.env.local` must match the cookie name in `server/.env`.
- Do not add route handlers under `client/app/api/`; they would shadow the FastAPI rewrite.

Run both halves with one command from the repo root:

```powershell
npm run setup             # first time: installs client + server dependencies
npm run dev               # FastAPI on :8000 + Next.js on :3000 together
```

Open <http://localhost:3000> -> redirects to `/login` -> **Continue with Elysiaa SSO**. After the callback you land in the empty workspace as Lead Developer (first sign-in) or as your invited role.

## 2. Run it

Prerequisites: Node.js 20.9+, npm, Python 3.12+ (managed by `uv`), `uv`, and a Neon Postgres database.

From the repo root:

```powershell
npm run setup                        # installs client + server dependencies
uv run --directory server alembic upgrade head   # creates schema "ergon" + 28 tables (run once)
npm run dev                          # FastAPI on :8000 + Next.js on :3000 together
```

`npm run dev` uses `concurrently` to run `dev:api` (uvicorn `--reload` on `:8000`) and `dev:web` (Next.js on `:3000`). To start just one half, use `npm run dev:api` or `npm run dev:web`.

Then:

- App: <http://localhost:3000> (redirects to `/login` until you sign in).
- Health: <http://localhost:8000/api/health> returns `{"status": "ok"}` once the database is reachable; <http://localhost:3000/api/health> works through the rewrite too.
- Interactive API docs: <http://localhost:8000/docs>.
- Login (after the client is wired, or directly): <http://localhost:8000/api/auth/login> redirects to Elysiaa SSO. The session cookie lands on the host you register in `ZITADEL_REDIRECT_URI` (by default the Next origin `:3000`, which forwards `/api/*` to this service).

If `DATABASE_URL` is missing the server still starts, but the first database call raises a clear error: `DATABASE_URL is not set. Copy server/.env.example to server/.env ...`.

### Verify

```powershell
cd server
uv run pytest                          # 76 tests against the real database, throwaway schema
uv run ruff check .                    # lint
uv run pyright                         # type check
uv run alembic check                   # models match migrations ("No new upgrade operations detected")
```

Tests never touch live data: `tests/conftest.py` creates a unique `ergon_test_<random>` schema inside the database in `DATABASE_URL`, runs there via `schema_translate_map`, then drops it. External services are fakes: `FakeZitadel` for Elysiaa SSO and a recording double for Resend.

### Dev smoke session (for curl)

```powershell
uv run python scripts/smoke_session.py mint     # prints a session token
# curl -H "Cookie: ergon_session=<token>" http://localhost:8000/api/bootstrap
uv run python scripts/smoke_session.py clean
```

### Migrations

```powershell
uv run alembic upgrade head
uv run alembic revision --autogenerate -m "what changed"
```

Review every generated migration by hand. Autogenerate in this repo has produced partial output in the past; check the generated file (schema `ergon`, enum types, no duplicate `priority` enum creation) before applying. Deploys never run migrations automatically.

### Docker (optional)

Build context is `server/`:

```powershell
docker build -t ergon-server .\server
docker run --rm -e DATABASE_URL="postgresql://..." ergon-server alembic upgrade head
docker run --rm -p 8080:8080 --env-file .\server\.env ergon-server
```

## 3. What is implemented

Base path `/api`. All mutations return the client store's `ActionResult` shape: `{"ok": true, "id"?, "key"?, "message"?, "xp"?, "unlocked"?}`. Errors are `{"error": "sentence"}`; validation errors add `details`. Unauthenticated requests get `401 {"error": "Not signed in."}`.

| Area | Endpoints |
|---|---|
| Auth | `GET/POST /api/auth/login`, `POST /api/auth/signup`, `GET /api/auth/callback`, `GET/PATCH /api/auth/me`, `PATCH /api/auth/me/notifications`, `POST /api/auth/logout` |
| Snapshot | `GET /api/bootstrap?teamId=` - the signed-in user's whole `AppData` shape, scoped to accessible teams |
| Teams | `POST /api/teams`, `PATCH /api/teams/{id}`, `POST /api/teams/{id}/members` (invite), `PATCH /api/users/{id}/role` |
| Projects | `POST /api/teams/{id}/projects`, `PATCH /api/projects/{id}`, `DELETE /api/projects/{id}` - each team starts with a `General` project; every project owns its own sprints and board |
| Settings | `PATCH /api/settings/workspace`, `PATCH /api/settings/notification-rules/{id}`, `PATCH /api/settings/xp-rules/{id}` |
| Sprints | `POST /api/projects/{id}/sprints` (also `POST /api/teams/{id}/sprints` with optional `projectId`, defaulting to the team's first project), `PUT /api/sprints/{id}/intent`, `POST /api/sprints/{id}/retrospectives` |
| Tasks | `POST /api/tasks`, `PATCH /api/tasks/{id}`, `POST /api/tasks/{id}/move`, `POST /api/tasks/{id}/comments`, `POST /api/tasks/{id}/subtasks`, `PATCH /api/tasks/{id}/subtasks/{sid}`, `POST /api/tasks/{id}/links`, `DELETE /api/tasks/{id}/links/{lid}` |
| Blockers | `POST /api/blockers`, `POST /api/blockers/{id}/resolve` |
| Planning | `PUT /api/planning/focus`, `POST/PATCH/DELETE /api/planning/commitments[/{id}]`, `POST /api/planning/plans/{id}/submit`, `POST /api/planning/plans/{id}/review`, `PUT /api/planning/plans/{id}/reflection` |
| Approvals | `POST /api/approvals`, `POST /api/approvals/{id}/decide` |
| Timeline | `POST /api/teams/{id}/timeline-phases`, `PATCH/DELETE /api/timeline-phases/{id}`, `POST /api/timeline-phases/{id}/email` |
| Notifications | `POST /api/notifications/{id}/read`, `POST /api/notifications/read-all` |

Rules carried over from the prototype:

- Leads see every team; supervisors and developers see only teams they belong to. A resource outside your teams is a 404.
- A team has one or more projects (created by leads). Sprints belong to a project: numbering restarts at `S01` per project, creating a new sprint completes only that project's active sprint, and the Board shows the active project's sprints and tasks. Removing a project with sprints cascades to its boards; the last project of a team cannot be removed.
- Only the assignee moves a task; a lead may move unassigned work. Nobody reviews their own plan or decides their own approval request.
- Creating a sprint completes the current active sprint and awards `sprint_finished` XP to contributors. New tasks never start as `done` (they enter `in_review`).
- XP awards are idempotent (`idempotency_key` unique) and existing ledger rows never change. Badges, streaks and level thresholds follow the prototype.
- Timeline phase emails are sent to every team member, recorded in `timeline_emails` and `email_log`, and only once per phase automatically (manual send always works).
- Timestamps are ISO-8601 UTC strings (`...Z`); dates are `YYYY-MM-DD`; optional fields are omitted when empty, matching `client/lib/types.ts`.

Not built yet: background scheduler for reminder rules (rules are stored and editable, nothing sends on a schedule), team deletion/archiving, file uploads, password management, MCP endpoint, and CSV exports.

## 4. Troubleshooting

| Symptom | Fix |
|---|---|
| `DATABASE_URL is not set` | Create `server/.env` from `server/.env.example` and fill `DATABASE_URL` |
| `relation "ergon.users" does not exist` | Run `uv run alembic upgrade head` from `server/` |
| Alembic: permission denied for schema / database | Let your Neon role create schemas, or run `CREATE SCHEMA IF NOT EXISTS ergon;` in the Neon SQL editor, then `alembic upgrade head` |
| Login bounces back with an error | `ZITADEL_REDIRECT_URI` and `ZITADEL_POST_LOGOUT_URI` must be registered **exactly** in the Zitadel app; check `PUBLIC_BASE_URL` and `COOKIE_SECURE` |
| Cookie not stored | `COOKIE_SECURE=true` only works over HTTPS; use `false` on `http://localhost` |
| Port 8000 in use | `uv run uvicorn app.main:app --port 8001` and update `API_BASE_URL` |
| Email not delivered | Set `RESEND_API_KEY` and a verified `EMAIL_FROM`, or check `email_log` (empty key logs `status=logged`) |
| pytest: schema/create permission errors | Tests need `CREATE` on the database in `DATABASE_URL` (Neon's default role has it) |
