# ERGON — Define the destination. Own the journey. Deliver together.

An interactive, frontend-only **Next.js mockup** of ERGON: a developer autonomy and execution platform built for student-union developer teams.

ERGON starts as an **empty workspace with one bootstrap Project Manager**. There are no pre-filled sprints, tasks, plans, people, approvals, notifications, XP or history. You build the workspace from scratch, using the product's real workflow.

![Empty ERGON workspace](client/qa/screens/empty-01-pm-overview.png)

## Run it

Requires Node.js 20.9+ and npm.

```bash
npm --prefix client install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). If a tab was already open before this update, refresh it once.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the Next.js dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm run qa:flow` | First-run journey: invite team → PM creates sprint → task → developer plans → supervisor approves → role checks → reset |
| `npm run qa:tour` | Capture empty-state screens in dark mode |
| `npm run qa:theme` | Verify dark/light toggle, legacy-key cleanup, and capture light-mode screens |
| `npm run qa:migrate` | Verify an existing v1 workspace upgrades Administrator → Project Manager without losing its team |

The QA scripts use Playwright, run in a throwaway browser profile, and need the dev server running. Set `CHROMIUM_PATH` if you want to point them at a specific Chromium.

## The empty workspace

- **Bootstrap project manager:** `Project Manager` (`pm@ergon.local`), the only account and team member on first load.
- **Empty by default:** zero sprints, responsibilities, plans, commitments, tasks, approvals, blockers, reviews, notifications, retrospectives, activity, XP, badges and streaks.
- **Configuration, not demo content:** the six badge definitions, five team achievements, reminder rules and XP rules are defaults so the system can work once you add people. The level thresholds are fixed.
- **Mock clock:** starts Monday 4 January 2027, 09:40 and advances one minute per write. The first sprint wizard pre-fills its dates from this clock.
- **Storage:** workspace data lives in `localStorage` under `ergon-mock-v3` using schema version 2. On load, legacy keys from earlier builds (`ergon-mock-v1`, `ergon-mock-v2`, `ergon-theme`) are removed. A saved version-1 workspace under `ergon-mock-v3` is upgraded in place: its Administrator becomes a Project Manager and its team data stays intact. Nothing is stored on the server.
- **Reset workspace:** avatar menu → **Reset workspace**, or **Reset** in the sidebar footer. This clears every invited person, sprint and artifact and returns to the original empty workspace. The light/dark preference is kept.
- **View as:** the avatar menu lists only real users in this workspace. Before inviting anyone, it shows only `Project Manager`.

## Build it from scratch

1. **Start as Project Manager.** Overview shows a three-step “Your workspace is empty” guide. The PM runs the workspace setup and the board; plan approvals belong to the supervisor.
2. **Invite your team.** Go to **Settings → Team → Invite member**. Add at least one **Supervisor** (non-technical oversight and approvals) and one or more **Developers** (people who own and deliver the work). You can also invite another **Project manager (PM)** or change roles later from the same tab.
3. **Create the first sprint.** As PM, choose **Create first sprint** in the guide or **New sprint** on the Board or Overview. Name it, set dates, define outcome-shaped objectives, then assign each developer a responsibility. Creating the first sprint opens it as `S01`. The wizard footer stays pinned while only the step body scrolls, including in short browser windows.
4. **Add the first tasks.** On the Board, use **Add task** or a column’s `+` to create tasks. Drag cards across the five columns or use a card’s move menu. Open a task for its thread, subtasks, links, blockers and updates.
5. **Plan the week.** Switch to a developer through **View as**. **My tasks** shows responsibilities and active work. **Planning** starts as Not started: add commitments with an expected outcome, then submit for review.
6. **Review and approve.** Switch to the supervisor. **Approvals** holds the submitted plan; approve it or request changes with a note. The supervisor can also decide approval requests, follow **Insights**, and see the plan on the read-only **Board**. A supervisor cannot create sprints, edit tasks, or open team settings.
7. **Keep delivery moving.** Switch back to the PM. Overview shows the delivery summary and anything waiting with the supervisor; **Board** is fully editable, blockers route to the PM by default, **Insights** begins filling as the team plans and delivers, and **Achievements** tracks shared wins. Approvals stay out of the PM's navigation and route-guarded.
8. **Configure the workspace.** As PM, Settings covers people, notification schedules, sprint defaults, XP rules and levels, and the role/permission matrix. Light and dark themes toggle from the top bar.

Because the week is mapped to the mock clock, the weekly reflection opens only after a plan week has ended; the weekly planning, task, approval, blocker, sprint and XP loops are all usable immediately.

## What’s inside

| Area | Capabilities |
| --- | --- |
| **Overview** | Role-aware: delivery overview, setup guide and supervisor queue summary for PMs; decision queue and team pulse for supervisors; sprint strip, week rhythm, focus list and activity for developers |
| **My tasks** | Developer responsibilities, flattened task list, status changes, blockers, recent updates |
| **Board** | Backlog, Todo, In progress, In review, Done; PM and developers can edit; supervisor reads; drag-and-drop and keyboard move menu; search; collapsible filters and objectives; task detail sheet |
| **Planning** | Developer weekly focus, day ledger, commitments, submit/resubmit, feedback; sprint plan tab; weekly reflection sheet with carry-forward |
| **Approvals** | Supervisor weekly plan reviews and approval requests with decisions and notes; developer's own plans, requests, and decision history; no PM access |
| **Achievements** | Levels, XP, streaks, badges, team achievements, XP ledger; team recognition for supervisors and PMs, never a leaderboard |
| **Insights** | Objectives, planning/reflection participation, unfinished commitments, blockers, work distribution, retrospectives; PM and supervisor |
| **Profiles** | `/team/[userId]` with responsibilities, active tasks, recognition, sprint history, role/access |
| **Settings** | Profile and notification preferences for everyone; team, sprint defaults, XP rules and permission matrix for PMs |
| **Themes** | **Night Shift** dark and **Daylight** light, toggled from the top bar, persisted, applied before first paint |

### Roles

| Role | Can do | Cannot do |
| --- | --- | --- |
| **Project manager (PM)** | Set up the workspace, invite people, assign roles, edit team profile, schedules, sprint defaults and XP rules; create sprints, assign responsibilities, edit and move tasks, start retrospectives, and read team insights. | Review weekly plans, decide approval requests, or open Approvals. |
| **Supervisor** | Non-technical oversight: review weekly plans, approve/reject/request changes on plans and approval requests, read team insights, view the board and achievements, and manage their own profile and notification preferences. | Create sprints, edit tasks, open Planning or My tasks, manage people, or change workspace rules. |
| **Developer** | Own weekly plans and reflections, create and move tasks, report and resolve blockers, raise approval requests, view their own approval history, earn XP and badges. | View team insights, manage the workspace, or review another developer's plan. |

## What is intentionally not here

This is a product mockup, not production infrastructure:

- No FastAPI, PostgreSQL, Alembic or Zitadel. There is no real authentication; “View as” switches between invited users for demo purposes.
- No email delivery, Discord or live GitHub API. PR/design links are attachments.
- No background job runner: reminder schedules are editable configuration, while notifications in the demo are triggered by actions.
- No multi-team tenancy, file uploads, password management or custom role definitions. Role assignments are editable; the permission matrix is fixed.
- No automatic OS color-scheme switching: the theme is a manual top-bar toggle and first visit defaults to dark.

## Technical shape

```text
argon/
├─ package.json                  # root scripts
├─ README.md
└─ client/                       # Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4
   ├─ app/
   │  ├─ layout.tsx, globals.css, icon.svg
   │  └─ (app)/                  # shell + routes: /, /board, /workspace, /planning, /approvals, /insights, /achievements, /settings, /team/[userId]
   ├─ components/
   │  ├─ ui/ common/ shell/ providers/
   │  └─ overview/ workspace/ board/ planning/ approvals/ achievements/ insights/ team/ settings/ tasks/ sprints/
   ├─ lib/
   │  ├─ types.ts                # domain entities
   │  ├─ initial-data.ts         # empty workspace + rule/badge definitions
   │  ├─ store.ts                # Zustand + Immer persisted state, migrations, actions
   │  ├─ domain.ts               # pure selectors and derived signals
   │  ├─ permissions.ts          # PM / supervisor / developer capability map
   │  ├─ format.ts, navigation.ts, theme.ts, utils.ts
   ├─ scripts/                   # qa-flow.mjs, qa-tour.mjs, qa-theme.mjs, qa-migrate.mjs, lib/browser.mjs
   └─ qa/screens/                # screenshots from the latest QA runs
```

### Domain invariants

- **Responsibility** (what someone is accountable for), **WeeklyPlan / Commitment** (what they intend to accomplish) and **Task** (work actually done) stay separate.
- A task may link to a responsibility, objective and weekly commitment; a commitment may produce zero or more tasks.
- **Self-initiated** is an origin marker on a responsibility or task, not a separate workflow.
- **Ordinary work needs no approval.** Approval requests cover scope, significant new features, architecture, cost, production risk or tooling with ongoing maintenance.
- **Separation of duties:** the PM sets up the workspace, runs sprints and manages the board; the supervisor independently reviews and approves plans and requests; developers own how the work gets done.
- **XP:** task 30, weekly plan on time 40, weekly review 25, blocker resolved 35, self-started improvement 45, objective shipped 100, sprint finished 80. All are configurable and can be disabled; every award has an idempotency key and existing ledger entries never change.
- **Levels:** Newcomer 0 · Contributor 120 · Builder 300 · Owner 550 · Momentum Maker 850 · Systems Thinker 1200 · Sprint Architect 1650 · ERGON Fellow 2150.
- **No individual leaderboard.** Supervisors see participation and shared outcomes, not ranked XP totals.

## Verification

Last verified in this workspace:

- `npm run lint` — clean
- `npm run typecheck` — clean
- `npm run build` — production build succeeds
- `npm run qa:flow` — 36 checks across empty start, invitations, compact sprint dialog layout, first sprint, first task, first plan, supervisor approval, role boundaries, insights and reset; 0 page errors
- `npm run qa:tour` — 12 dark-mode empty-state screenshots at 1440×1000 and 390×844; 0 console errors
- `npm run qa:theme` — 7 checks for default theme, legacy-key cleanup, empty fresh state, toggle, persistence and switch-back; 7 light-mode screenshots; 0 console errors
- `npm run qa:migrate` — 10 checks upgrading a version-1 Administrator workspace to version 2 with a Project Manager, preserved supervisor/team, and updated team roles; 0 page errors

28 screenshots live in [`client/qa/screens`](client/qa/screens): the first-run journey and compact wizard (`empty-01` … `empty-09`), the empty dark tour (`empty-tour-*`) and the light-mode set (`light-empty-*`).

## Path to production

1. Replace store actions with typed API calls against a FastAPI service; the types in `client/lib/types.ts` map to the PostgreSQL entities in the brief.
2. Add `server/` with SQLModel/SQLAlchemy models, Alembic migrations, Pydantic schemas, services and routers.
3. Introduce TanStack Query for server state while keeping pure selectors in `lib/domain.ts`.
4. Add Zitadel OIDC and map organization/app roles (`pm`, `supervisor`, `developer`) to the permission map; replace the “View as” switch with real sessions.
5. Move notifications, reminders and XP side effects into transactional service/job functions, retaining the idempotency keys used here.

## Design notes

- **Dark (Night Shift):** canvas `#090D0C`, surface `#101614`, raised `#151D1A`, ink `#EFF4F0`, accent `#8DE2B0`, tint overlays in white alpha.
- **Light (Daylight):** canvas `#F5F4EF`, surface `#FFFFFF`, raised `#FBFAF7`, ink `#141B17`, accent `#157A54`, secondary text `#4F5C55`.
- **Type:** Instrument Sans for the whole interface; JetBrains Mono only for keys, dates and a few raw numbers.
- **Geometry:** 14px panels, 8px controls, hairline borders, minimal elevation, no gradient heroes or glass effects.
- **Theming:** CSS variables drive every colour, overlay, shadow, ring and native control. The toggle sets `data-theme` on `<html>`; the theme is applied before first paint and stored separately from workspace data.
- **Dialogs:** Radix Dialog is positioned with CSS `translate`; the entrance keyframes animate only opacity and scale so centring is never doubled. The sprint wizard is a flex column with a fixed header, step rail and footer around one `overscroll-contain` scrolling body.
- **Signature details:** the seven-day Week Rhythm strip and the Responsibility → Commitment → Task thread on task detail.
- **Restraint:** no leaderboards, no confetti, no page-load animation cascade; motion only explains a user action.
