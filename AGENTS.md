# ERGON - repo rules for agents

ERGON is a developer autonomy and execution platform for student-union developer teams. `client/` is the Next.js 16 mockup (still localStorage-backed). `server/` is the FastAPI service that will replace the store. `config.md` documents every environment value.

## Commands

```bash
# repo root
npm run setup                    # installs client/ + server/ dependencies (once)
npm run dev                      # concurrently: FastAPI :8000 (reload) + Next.js :3000
npm run dev:api / dev:web        # just one half
npm run build / start            # production client build / serve
npm run lint / typecheck         # client ESLint / TypeScript
npm run server:test / server:lint

# server (run from server/ or with uv run --directory server)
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
- Teams own projects; projects own sprints, and sprints own tasks/plans/approvals. Every team is created with a `General` project (default name in `domain/catalog.py`). Sprint codes are unique per project (`uq_sprints_project_code`), creating a sprint completes only that project's active sprint, and the Board is the active project's board. `create_sprint` (team route, optional `projectId`) and `create_sprint_in_project` share `_create_sprint`. Deleting a project cascades through its sprints; the last project of a team cannot be deleted. Bootstrap includes `projects`.
- `award_xp` / `evaluate_achievements` live in `services/gamification_services.py`. Every award has a unique `idempotency_key`; ledger rows never change. `evaluate_achievements` flushes first so pending XP/blocker rows count. The session runs with `autoflush=False` - call `db.flush()` before querying after a mutation.
- Role rules live in `app/domain/permissions.py`, a mirror of `client/lib/permissions.ts`. Only the assignee moves a task (lead for unassigned). Nobody reviews their own plan or decides their own approval request.
- Catalogs in `app/domain/catalog.py` (badges, team achievements, XP rules, notification rules, level thresholds) mirror `client/lib/initial-data.ts`. `workspace_settings` is one row of JSONB config; new keys merge from defaults on read.
- `email_services.py` is the single Resend choke point. Empty `RESEND_API_KEY` renders and logs only (`email_log.status = logged`). Email failures never fail a request. Templates live in `app/templates/emails/` (inside `app/` so Docker bakes them in).
- Alembic migrations are hand-reviewed; the initial migration was generated and fixed by hand (schema creation, enum drop list, `position` column). Deploys never run migrations. `alembic/env.py` uses `DATABASE_URL_DIRECT` when set and only compares the ERGON schema.

## Auth invariants (Elysiaa SSO = Zitadel OIDC)

- PKCE public client, no client secret; code exchange server-side; verifier only in the signed HttpOnly 10-minute `ergon_oauth` cookie.
- Zitadel may return an ID token with only `sub`. When name/email are missing, the callback calls the OIDC `userinfo` endpoint with the access token and merges claims (`profile_from_claims`; ignores userinfo if its `sub` differs; failure never blocks sign-in). Existing users are updated on their next login.
- Sessions are DB rows; the cookie holds a random token, the DB stores only its sha256. Rolling refresh at half TTL.
- Roles live in the local `users.role` and `team_members.team_role` columns - not in Zitadel.
- First sign-in to an empty workspace becomes Lead Developer. Invited people are placeholder `users` rows (`zitadel_sub IS NULL`); first sign-in adopts the row by email so memberships and the invited role survive. Later unknown users start as developer.
- Logout revokes the session and returns the Zitadel `end_session` URL; the client must navigate to `logoutUrl`.
- `next` redirects always go through `app/utils.py:local_path()`.

## Tests

- `tests/conftest.py` creates schema `ergon_test_<uuid8>` on the database in `DATABASE_URL`, runs via `schema_translate_map`, truncates all tables after each test, drops the schema at the end. Never point tests at the live schema.
- Fakes: `FakeZitadel` (dependency override for `get_zitadel`), `sent_emails` (replaces `email_services._deliver` and sets a fake Resend key), `sign_in` (mints a real session cookie), `make_user`.
- `tests/helpers.py` has team/sprint/task builders; `bootstrap(client)` returns the snapshot.
- 76 tests cover auth (including userinfo profile enrichment), teams, projects, sprints, tasks, blockers, planning, reflection/carry-forward, approvals, timeline email, settings, notifications and bootstrap scoping.

## Client invariants (wired to the API)

- Read `client/AGENTS.md` and `client/node_modules/next/dist/docs/` before writing Next code. Next here is 16.5.3.
- `client/next.config.ts` rewrites `afterFiles` `/api/:path*` to `${API_ORIGIN}/api/:path*` (`API_ORIGIN` from `client/.env.local`, default `http://localhost:8000`). Never add route handlers under `client/app/api/`; they would shadow the rewrite.
- `client/proxy.ts` is the route guard (NOT `middleware.ts`). It only checks that the `ergon_session` cookie (`SESSION_COOKIE_NAME`) exists and redirects to `/login?next=...`. Real authorization is server-side. `/login` is the only public page.
- `client/lib/api-client.ts` is the only fetch layer (`apiFetch`, `apiAction`); a 401 triggers a full navigation to `/login`. `client/app/login/page.tsx` is the Elysiaa SSO entry (GET `/api/auth/login`, POST `/api/auth/signup`).
- `client/lib/store.ts` is a server-backed Zustand store: `AppProvider` loads `GET /api/bootstrap?teamId=`, every action is async, calls `apiAction` on the matching FastAPI route, then `refresh()`es the snapshot. Nothing is written to localStorage except the theme and the active-team / active-project ids (`ergon-active-team-v1`, `ergon-active-project-v1`).
- Projects: `getActiveProject` / `getProjectSprints` scope the Board and `getActiveSprint` (used by planning, New sprint, New task) to the active project; `getTeamSprints` stays team-wide for team-level pages. `ProjectSwitcher` (Board controls + empty state) switches/creates projects; `ProjectsPanel` in Settings → Team renames/removes them. `state.createSprint` posts to `/api/projects/{activeProjectId}/sprints`. A new team starts with one `General` project so it has a board immediately.
- Views call store actions with `await` (`const result = await state.moveTask(...)`). Add new mutations as store actions, not ad-hoc fetch calls in components.
- Roles are real: `state.currentUserId` is always the signed-in user. There is no "view as" switch and no "reset workspace": the account menu and sidebar offer **Sign out** (`POST /api/auth/logout`, then navigate to `logoutUrl` or `/login`).
- The old Playwright scripts (`client/scripts/qa-*.mjs`) still target the previous localStorage prototype and must be updated before they can serve as regression checks.
- Atlas patterns applied: `fullstack-app-core`, `fullstack-folder-structure`, `client-server-boundary`, `auth-session-model`, `family-member-sso`, `sync-sqlalchemy-pg8000-neon`, `live-neon-test-isolation`, `fullstack-app-bootstrap`.
