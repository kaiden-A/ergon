# ERGON - repo rules for agents

ERGON is a developer autonomy and execution platform for student-union developer teams. `client/` is the Next.js 16 mockup (still localStorage-backed). `server/` is the FastAPI service that will replace the store. `config.md` documents every environment value.

## Commands

```bash
# client (unchanged mockup)
npm run dev                      # Next.js dev server, :3000
npm run lint / typecheck / build
npm run qa:flow / qa:teams / qa:timeline / qa:autofill / qa:tour / qa:theme

# server (run from server/ or with uv run --directory server)
uv sync
uv run alembic upgrade head      # creates schema "ergon" + 28 tables
uv run uvicorn app.main:app --reload --port 8000
uv run pytest                    # live Postgres, throwaway schema; needs DATABASE_URL
uv run ruff check .              # lint (ruff format . to format)
uv run pyright                   # type check
uv run alembic check             # models vs migrations
uv run python scripts/smoke_session.py mint|clean
```

## Server invariants

- FastAPI + Pydantic v2 + sync SQLAlchemy 2 + pg8000. Never asyncpg/psycopg; never `SET search_path`.
- Every table is schema-qualified: `Base.metadata = MetaData(schema=settings.db_schema)` (default `ergon`). The initial migration creates the schema.
- DB columns are snake_case; wire JSON is camelCase built explicitly in `app/serializers.py` (mirrors `client/lib/types.ts`). Optional fields are omitted when empty.
- Timestamps are tz-aware UTC in the DB and ISO-8601 UTC strings (`...Z`) on the wire; date-only values are `YYYY-MM-DD` strings. This deliberately adapts the Atlas "millisecond" rule to the existing client format.
- Errors are `{"error": "sentence"}`; 422 validation adds `details`. Services raise `app/services/errors.py` exceptions; `main.py` maps them. Routers stay thin.
- Ownership / team scope is checked on every read and write. Leads see all teams; supervisors and developers see only teams they belong to; missing and not-accessible both return 404.
- `award_xp` / `evaluate_achievements` live in `services/gamification_services.py`. Every award has a unique `idempotency_key`; ledger rows never change. `evaluate_achievements` flushes first so pending XP/blocker rows count. The session runs with `autoflush=False` - call `db.flush()` before querying after a mutation.
- Role rules live in `app/domain/permissions.py`, a mirror of `client/lib/permissions.ts`. Only the assignee moves a task (lead for unassigned). Nobody reviews their own plan or decides their own approval request.
- Catalogs in `app/domain/catalog.py` (badges, team achievements, XP rules, notification rules, level thresholds) mirror `client/lib/initial-data.ts`. `workspace_settings` is one row of JSONB config; new keys merge from defaults on read.
- `email_services.py` is the single Resend choke point. Empty `RESEND_API_KEY` renders and logs only (`email_log.status = logged`). Email failures never fail a request. Templates live in `app/templates/emails/` (inside `app/` so Docker bakes them in).
- Alembic migrations are hand-reviewed; the initial migration was generated and fixed by hand (schema creation, enum drop list, `position` column). Deploys never run migrations. `alembic/env.py` uses `DATABASE_URL_DIRECT` when set and only compares the ERGON schema.

## Auth invariants (Elysiaa SSO = Zitadel OIDC)

- PKCE public client, no client secret; code exchange server-side; verifier only in the signed HttpOnly 10-minute `ergon_oauth` cookie.
- Sessions are DB rows; the cookie holds a random token, the DB stores only its sha256. Rolling refresh at half TTL.
- Roles live in the local `users.role` and `team_members.team_role` columns - not in Zitadel.
- First sign-in to an empty workspace becomes Lead Developer. Invited people are placeholder `users` rows (`zitadel_sub IS NULL`); first sign-in adopts the row by email so memberships and the invited role survive. Later unknown users start as developer.
- Logout revokes the session and returns the Zitadel `end_session` URL; the client must navigate to `logoutUrl`.
- `next` redirects always go through `app/utils.py:local_path()`.

## Tests

- `tests/conftest.py` creates schema `ergon_test_<uuid8>` on the database in `DATABASE_URL`, runs via `schema_translate_map`, truncates all tables after each test, drops the schema at the end. Never point tests at the live schema.
- Fakes: `FakeZitadel` (dependency override for `get_zitadel`), `sent_emails` (replaces `email_services._deliver` and sets a fake Resend key), `sign_in` (mints a real session cookie), `make_user`.
- `tests/helpers.py` has team/sprint/task builders; `bootstrap(client)` returns the snapshot.
- 66 tests cover auth, teams, sprints, tasks, blockers, planning, reflection/carry-forward, approvals, timeline email, settings, notifications and bootstrap scoping.

## Client invariants (still the mockup)

- Read `client/AGENTS.md` and `client/node_modules/next/dist/docs/` before writing Next code. Next here is 16.5.3.
- `client/` has no `proxy.ts` and no `/api` rewrite yet; `client/next.config.ts` has only dev indicators and Tailwind rules. Adding the server wiring means: `afterFiles` rewrite `/api/:path*` -> `${API_ORIGIN}/api/:path*`, `proxy.ts` guarding on `ergon_session`, `lib/api-client.ts`, and replacing the Zustand localStorage actions with API calls (bootstrap payload matches the old `AppData` shape, plus `now` and `levels`).
- There must never be a route handler under `client/app/api/`; it would shadow the rewrite.
- QA scripts (`client/scripts/qa-*.mjs`) currently drive the localStorage prototype and will need updating after wiring.
- Atlas patterns applied: `fullstack-app-core`, `fullstack-folder-structure`, `client-server-boundary`, `auth-session-model`, `family-member-sso`, `sync-sqlalchemy-pg8000-neon`, `live-neon-test-isolation`, `fullstack-app-bootstrap`.
