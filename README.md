# ERGON — Define the destination. Own the journey. Deliver together.

ERGON: a developer autonomy and execution platform for student-union developer teams. Next.js 16 client + FastAPI/PostgreSQL server, signed in through Elysiaa SSO. It was first built as a frontend-only mockup; the client now runs against the API (see [Backend](#backend-fastapi) and [`config.md`](config.md)).

ERGON starts as an **empty workspace with one bootstrap Lead Developer and no teams**. There is no pre-filled team, timeline, sprint, task, plan, person, approval, notification, XP or history. The first step is creating a team; invitations and boards open after that.

![Empty ERGON workspace](client/qa/screens/empty-01-lead-overview.png)

## Run it

Requires Node.js 20.9+, npm, Python 3.12+ and `uv`. Fill `server/.env` first (see [`config.md`](config.md)).

```bash
npm run setup      # first time: installs client + server dependencies
npm run dev        # starts FastAPI (:8000) and Next.js (:3000) together
```

Open [http://localhost:3000](http://localhost:3000). Signed-out visitors land on `/login` and continue with Elysiaa SSO.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start FastAPI (`:8000`) and Next.js (`:3000`) together |
| `npm run dev:api` | FastAPI only (uvicorn `--reload`) |
| `npm run dev:web` | Next.js only |
| `npm run setup` | Install client and server dependencies |
| `npm run build` | Production build (client) |
| `npm run start` | Serve the production client build |
| `npm run lint` | ESLint (client) |
| `npm run typecheck` | TypeScript, no emit (client) |
| `npm run server:test` | Server pytest against the database in `server/.env` |
| `npm run server:lint` | Server ruff check |
| `npm run qa:flow` | First-run journey: create team → invite team → lead creates sprint → task ownership + assignee-only move → plan → lead/supervisor reviews + self-review guard → developer role gates → reset |
| `npm run qa:teams` | Multi-team journey: Workspace directory, creating a second team, active-team switcher, isolated boards, shared members and persona scoping |
| `npm run qa:timeline` | Timeline journey: phases, Fill for me, current-phase hero, highlights, phase emails, sent log, role rules and team scoping |
| `npm run qa:autofill` | Every **Fill for me** draft: team, invite, sprint wizard, task, commitment, approval request, timeline phase, retrospective, and weekly reflection |
| `npm run qa:tour` | Capture empty-state screens in dark mode |
| `npm run qa:theme` | Verify dark/light toggle, legacy-key cleanup, and capture light-mode screens |

The QA scripts use Playwright, run in a throwaway browser profile, and need the dev server running. Set `CHROMIUM_PATH` if you want to point them at a specific Chromium.

## The empty workspace

- **Bootstrap lead developer:** `Lead Developer` (`lead@ergon.local`), the only account on first load. No teams exist yet.
- **Empty by default:** no teams, memberships, timeline phases, timeline emails, sprints, responsibilities, plans, commitments, tasks, approvals, blockers, reviews, notifications, retrospectives, activity, XP, badges or streaks.
- **Create team first:** the first step is **Create your team** (Workspace tab, Overview guide, or Settings → Team). You become its lead developer. Invitations are locked until a team exists.
- **Configuration, not demo content:** the six badge definitions, five team achievements, reminder rules and XP rules are defaults so the system can work once you add people. The level thresholds are fixed.
- **Mock clock:** starts Monday 4 January 2027, 09:40 and advances one minute per write. Sprint dates, timeline positioning and “where we are now” all read from this clock.
- **Storage:** workspace data lives in `localStorage` under `ergon-mock-v7`. Earlier builds’ keys (`ergon-mock-v1` through `ergon-mock-v6`, `ergon-theme`) are removed on load, so the workspace starts clean. Nothing is stored on the server.
- **Reset workspace:** avatar menu → **Reset workspace**, or **Reset** in the sidebar footer. This removes every team, membership, timeline, sprint and artifact, and returns to the original team-less empty workspace. The light/dark preference is kept.
- **View as:** the avatar menu lists only real users in this workspace. Before inviting anyone, it shows only `Lead Developer`.

## Workspace, teams and context

- **Workspace tab (`/workspace`)** is the home for every team you have. Each card shows the team name, purpose, active sprint, member counts, board task progress and member avatars. Cards also show which team is active.
- **Create as many teams as you need.** A lead developer can create a new team from Workspace. The new team becomes active and starts with its own empty board, people, timeline and sprints.
- **The active team is always visible.** A team switcher sits in the top bar on every page, showing the current team name. Opening it lists all teams you belong to (all teams for a lead developer), their member counts, and a link back to Workspace.
- **Board knows its team.** The Board eyebrow starts with the active team name, for example `Alpha Product Team · S01 · 4–17 Jan 2027`. Switching teams from the top bar updates the Board in place and loads that team’s sprints and tasks only.
- **Everything follows the active team:** people, timeline phases, timeline emails, sprints, responsibilities, tasks, weekly plans, commitments, approvals, blockers, retrospectives, insights, team achievements, XP, badges and activity.
- **Team settings follow the active team too.** Settings → Team edits the active team’s name and purpose, lists its members, and invites people into it. To edit another team, switch to it from the top bar.
- **Shared people:** a developer or supervisor can belong to more than one team. Inviting an existing workspace email to another team adds a membership without creating a duplicate account; their workspace role stays the same. Supervisors and developers only see teams they belong to.
- **Switch persona:** changing persona lands on a team that persona belongs to. The lead developer sees every team.

![Workspace with two teams](client/qa/screens/teams-02-workspace-multi.png)

## Timeline — the shared six-month roadmap

**Timeline (`/timeline`) replaces Planning in the main navigation.** Weekly Planning still exists for lead developers and developers; it is opened from the **Open planning** button on Overview, from My tasks, or directly at `/planning`. The main nav is for the shared roadmap everyone should see.

- **Shaped by the lead developer and supervisor.** Both roles can add, edit, highlight and remove phases and send phase emails. Developers see the same timeline read-only. Everyone on the team can open it.
- **Six-month view.** Add three or four phases; the page calculates the overall span and progress from the first start date to the last end date. `Fill for me` drafts sequential phases with the next sensible dates.
- **Where we are now.** A dedicated top card shows today’s date, the phase covering today, its progress, the roadmap progress bar with a “Today” marker, and the next phase if the team is between phases.
- **Highlighted focus.** One phase can be pinned by the lead developer or supervisor. It appears in a separate amber “Highlighted focus” card for everyone and carries a **Highlighted** badge in the list. Highlighting is a focus signal, not a status change; the real current phase stays driven by dates.
- **Phase list.** Past phases read **Completed**, the current phase reads **Now** with a progress bar, and future phases read **Upcoming** with a countdown. Each card shows its dates, description and email-reminder state.
- **Phase emails.** When a phase starts on or before today and email reminders are on, creating it automatically sends a phase update to every team member. Any phase can also be sent manually with **Email phase**. In this prototype, sending writes to a **Sent log** with the subject and recipient count and creates in-app notifications; no real email leaves the browser. Editing a current phase sends its first reminder if one has not been logged yet.

![Timeline with three phases and highlighted focus](client/qa/screens/timeline-04-highlight-moved.png)

## Fill for me — prototype autofill

Most creation forms include a **Fill for me** helper (the wand button in the mint-tinted strip). It drafts sensible sample content straight into the boxes so you can skip typing:

- **Create team / New team / Team profile** — team name and purpose, using a different suggestion when earlier suggested names are taken.
- **Invite member** — name, email and title matched to the selected role.
- **New sprint wizard** — sprint name, description, two objectives, and each developer’s responsibility, summary and expectations. The lead developer can be included alongside other developers. Sprint numbering is per team, so every team starts at `S01`.
- **Add task** — title, description, assignee, linked responsibility, sprint objective and a due date inside the sprint.
- **Weekly commitment** — commitment, expected outcome, context notes, effort estimate and responsibility link.
- **New approval request** — title, proposal, reason, expected impact, estimated effort, and a related task when opened from a task.
- **Timeline phase** — the next phase title, description and sensible dates.
- **Start retrospective** — summary, what worked, what didn’t, and experiments.
- **Weekly reflection** — notes for every unfinished commitment, the three reflection answers, and carry-forward for unfinished work.

Rules it follows:

- It fills **only empty fields**; anything you already typed is preserved.
- Every filled value stays editable, and you always press **Save / Create / Send** yourself.
- Nothing calls an external AI service. The drafts are deterministic prototype content in `client/lib/drafts.ts`.

![Fill for me drafting the sprint wizard](client/qa/screens/autofill-03-sprint-step-1.png)

## Build it from scratch

1. **Start as Lead Developer.** Overview shows a three-step “Your workspace is empty” guide: create your team, invite your people, create the first sprint. No team exists yet.
2. **Create your team.** Choose **Create your team** on Overview, open **Workspace**, or use **Settings → Team**. Give the team a name and a one-line purpose, or press **Fill for me**, then **Create team**. You become its lead developer; Workspace and the top-bar switcher now show it as active.
3. **Invite your team.** Open **Settings → Team**. Add at least one **Supervisor** (non-technical oversight and approvals) and one or more **Developers**.
4. **Create the first sprint.** As lead developer, choose **Create first sprint** in the guide or **New sprint** on the Board or Overview. Name it, set dates, define outcome-shaped objectives, then assign responsibilities. The lead developer appears in the assignment list too and can be toggled off if they are not carrying a domain this sprint. Creating the first sprint opens it as `S01` for that team.
5. **Add the first tasks.** On the Board, use **Add task** or a column’s `+`. Open a task for its thread, subtasks, links, blockers and updates. **Only the assignee can move a task forward.** Lead developers and developers can create and edit task details, but a task assigned to someone else has no drag handle, no status selector and no move actions for anyone else. Unassigned tasks can only be moved by a lead developer until somebody owns them.
6. **Plan the week.** Lead developers and developers both own weekly plans. Open **Open planning** from Overview, or go to `/planning`; add commitments and submit for review. **My tasks** (`/my-tasks`) shows own responsibilities and active work. Normal developers have **no Approvals page**: if they need scope or architecture sign-off, they open their own task and use **Raise approval request**, or use **Request change** on an approved plan.
7. **Review and approve.** **Approvals** is visible only to the supervisor and lead developer. Both can review submitted plans and decide approval requests for teammates. Nobody can review or decide their own plan or request; a lead developer’s own plan waits for the supervisor or another lead developer. Supervisors also follow **Insights**, shape the **Timeline**, and see the plan on the read-only **Board**; they cannot create sprints, edit tasks, or open team settings.
8. **Keep delivery moving.** Switch back to the lead developer. Overview shows the delivery summary and the shared review queue; **Board** is fully editable, blockers route to the lead developer by default, **Insights** begins filling as the team plans and delivers, and **Achievements** tracks shared wins and the lead developer’s own XP and badges. A lead developer never gets review controls on their own plan or request.
9. **Shape the Timeline.** Open **Timeline**. Press **Add phase** (or **Add first phase**) and use **Fill for me** to draft Phase 1, Phase 2 and Phase 3 across roughly six months. Keep **Highlight this phase for everyone** on for the focus phase and keep **Email the team when this phase starts** on. Adding a phase that covers today sends its phase email to the team. Future phases stay **Upcoming** until their dates arrive; use **Email phase** to send one manually. Everyone can see the **Where we are now** card, the highlighted focus and the sent log.
10. **Add another team.** Open **Workspace → New team**. The new team becomes active, appears alongside your first team in Workspace and the top-bar switcher, and starts with its own empty board and timeline.
11. **Configure the workspace.** As lead developer, Settings covers team creation/editing, people, notification schedules, sprint defaults, XP rules and levels, and the role/permission matrix. Light and dark themes toggle from the top bar.

Because the week is mapped to the mock clock, the weekly reflection opens only after a plan week has ended; the weekly planning, task, approval, blocker, sprint and XP loops are all usable immediately.

## What’s inside

| Area | Capabilities |
| --- | --- |
| **Workspace** | All teams you have as cards: name, purpose, active sprint, member counts, task progress, avatars, Active badge, **New team**, **Team settings**, **Open board** / **Make active & open board** |
| **Timeline** | Shared six-month roadmap: **Where we are now**, phase progress, roadmap progress with Today marker, **Highlighted focus**, phase list, add/edit/remove phases, **Email phase**, sent log, Fill for me phase drafts |
| **Overview** | Role-aware: delivery overview, setup guide and supervisor queue summary for lead developers; decision queue and team pulse for supervisors; sprint strip, week rhythm, focus list and activity for developers |
| **My tasks** | `/my-tasks`; lead developer and developer responsibilities, flattened task list, status changes, blockers, recent updates |
| **Board** | Active team’s sprints only; Backlog, Todo, In progress, In review, Done; lead developer and developers edit details, supervisor reads; **only the assignee moves a task** (unassigned work is moved by a lead developer); drag-and-drop and keyboard move menu are shown only on movable tasks; search; filters and objectives; task detail sheet; team name in eyebrow + top bar |
| **Planning** | `/planning`, linked from Overview; lead developer and developer weekly focus, day ledger, commitments, submit/resubmit, feedback; sprint plan tab; weekly reflection sheet with carry-forward |
| **Approvals** | Visible to **supervisor and lead developer only** (normal developers get a role-gated page). Both can review submitted plans and decide approval requests for teammates with notes; nobody can review or decide their own. History is scoped to the active team. |
| **Achievements** | Levels, XP, streaks, badges, team achievements, XP ledger per team; lead developer and developers earn recognition; supervisor sees team recognition; never a leaderboard |
| **Insights** | Objectives, planning/reflection participation, unfinished commitments, blockers, work distribution, retrospectives; lead developer and supervisor |
| **Profiles** | `/team/[userId]` with responsibilities, active tasks, recognition, sprint history, role/access for the active team |
| **Settings** | Profile and notification preferences for everyone; active team creation/editing, members, sprint defaults, XP rules and permission matrix for lead developers |
| **Top bar** | Team switcher with active team name, team list with member counts, and link to Workspace; notifications; theme toggle; persona switch |
| **Themes** | **Night Shift** dark and **Daylight** light, toggled from the top bar, persisted, applied before first paint |

### Roles

| Role | Can do | Cannot do |
| --- | --- | --- |
| **Lead Developer** | Lead workspace setup and delivery: create teams, switch between all teams, invite people, assign roles, edit team profile, schedules, sprint defaults and XP rules; create sprints, assign responsibilities, edit task details, review teammates’ plans and decide their approval requests, start retrospectives, shape the timeline, and read team insights. **Also works as a developer:** owns weekly plans, My tasks, blockers, own approval requests, XP and badges; can move only tasks assigned to them. | Review or decide their own plan/request, move a task assigned to someone else, create approval requests on another person’s task, or see Approvals removed for developers. |
| **Supervisor** | Non-technical oversight: review weekly plans, approve/reject/request changes on plans and approval requests, read team insights, view the board and achievements, shape the timeline, and manage their own profile and notification preferences. | Create sprints, edit tasks, move tasks, open Planning or My tasks, manage people, or change workspace rules. |
| **Developer** | Own weekly plans and reflections, create tasks and edit their details, move **their own assigned tasks** forward, report and resolve blockers, raise approval requests from their own tasks or an approved plan, earn XP and badges, and see the shared timeline. | Open Approvals, review or approve anything, move a task assigned to someone else, view team insights, manage the workspace, or shape the timeline. |

## What is intentionally not here

This is a product mockup, not production infrastructure:

- No FastAPI, PostgreSQL, Alembic or Zitadel. There is no real authentication; “View as” switches between invited users for demo purposes.
- No email delivery, Discord or live GitHub API. Phase emails are simulated with a sent log and in-app notifications; PR/design links are attachments.
- No background job runner: reminder schedules and future timeline phase emails are represented in the prototype by current-phase sends and manual **Email phase** sends; no scheduler runs in the background.
- No cross-workspace tenancy, team deletion/archiving, file uploads, password management or custom role definitions. One workspace can hold multiple teams; role assignments are editable and the permission matrix is fixed.
- No external AI calls: **Fill for me** is deterministic local prototype content.
- No automatic OS color-scheme switching: the theme is a manual top-bar toggle and first visit defaults to dark.

## Technical shape

```text
argon/
├─ package.json                  # root scripts
├─ README.md
└─ client/                       # Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4
   ├─ app/
   │  ├─ layout.tsx, globals.css, icon.svg
   │  └─ (app)/                  # shell + routes: /, /workspace, /my-tasks, /board, /timeline, /planning, /approvals, /insights, /achievements, /settings, /team/[userId]
   ├─ components/
   │  ├─ ui/ common/ shell/ providers/
   │  └─ workspace/ overview/ board/ timeline/ planning/ approvals/ achievements/ insights/ team/ settings/ tasks/ sprints/
   ├─ lib/
   │  ├─ types.ts                # domain entities
   │  ├─ initial-data.ts         # team-less empty workspace + rule/badge definitions
   │  ├─ store.ts                # Zustand + Immer persisted state and actions
   │  ├─ domain.ts               # pure selectors, active-team scoping and derived signals
   │  ├─ drafts.ts               # deterministic Fill for me content
   │  ├─ permissions.ts          # Lead Developer / Supervisor / Developer capability map
   │  ├─ format.ts, navigation.ts, theme.ts, utils.ts
   ├─ scripts/                   # qa-flow.mjs, qa-teams.mjs, qa-timeline.mjs, qa-autofill.mjs, qa-tour.mjs, qa-theme.mjs, lib/browser.mjs
   └─ qa/screens/                # screenshots from the latest QA runs
```

### Domain invariants

- **Workspace → teams:** the workspace starts with `teams: []` and `activeTeamId: null`. The lead developer creates teams; each creation enrolls the creator as team lead and makes the new team active. Resetting the workspace clears all teams and timelines.
- **Active-team scoping:** `teamMembers`, timeline phases and timeline emails carry `teamId`; sprints carry `teamId`; tasks, commitments, plans, approvals, blockers and retrospectives scope through their sprint; XP transactions, badges, streaks and activity carry `teamId`. Domain selectors default to `activeTeamId`.
- **Membership:** lead developers can switch to any team. Supervisors and developers only see and switch between teams they belong to. Inviting an existing workspace user adds a membership in the active team without duplicating the account.
- **Lead developer = developer + reviewer + lead:** `isDeveloperRole(role)` is true for `lead` and `developer`. Both own weekly plans, My tasks, blockers, approval requests, XP and badges, and count in planning participation. `lead` and `supervisor` both have `view_approvals`, `review_plans` and `decide_approvals`. A normal `developer` has none of those three permissions: no Approvals nav, no Approvals page, and no approval actions to perform. Self-review is blocked in both store actions and UI (`plan.userId !== actor.id`, `approval.requesterId !== actor.id`).
- **Task ownership:** `canMoveTask(task, user)` allows movement only when the user is the assignee. An unassigned task can be moved only by a lead developer. The Board drag handle and move menu are hidden or explain the block for non-assignees, the task sheet hides the status selector, and `moveTask` enforces the same rule in the store. Editing details remains a separate capability.
- **Timeline:** phases belong to one team. Status is date-derived (`Completed` / `Now` / `Upcoming`), at most one phase per team is highlighted, and a phase email exists only in the team’s sent log plus in-app notifications. Creating a current phase with reminders on, editing a current phase that has no email yet, or pressing **Email phase** creates one.
- **Responsibility** (what someone is accountable for), **WeeklyPlan / Commitment** (what they intend to accomplish) and **Task** (work actually done) stay separate. A task may link to a responsibility, objective and weekly commitment.
- **Self-initiated** is an origin marker on a responsibility or task, not a separate workflow.
- **Ordinary work needs no approval.** Approval requests cover scope, significant new features, architecture, cost, production risk or tooling with ongoing maintenance.
- **Separation of duties:** the lead developer sets up teams and workspace, runs sprints, shapes the timeline and manages the board; the lead developer and supervisor can both review teammates’ plans and approval requests; developers raise requests from their own task or approved plan and own how the work gets done. Nobody reviews their own work.
- **XP:** task 30, weekly plan on time 40, weekly review 25, blocker resolved 35, self-started improvement 45, objective shipped 100, sprint finished 80. All are configurable and can be disabled; every award has an idempotency key and existing ledger entries never change. XP and badges are per team.
- **Levels:** Newcomer 0 · Contributor 120 · Builder 300 · Owner 550 · Momentum Maker 850 · Systems Thinker 1200 · Sprint Architect 1650 · ERGON Fellow 2150.
- **No individual leaderboard.** Supervisors see participation and shared outcomes, not ranked XP totals.

## Verification

Last verified in this workspace:

- `npm run lint` — clean
- `npm run typecheck` — clean
- `npm run build` — production build succeeds
- `npm run qa:flow` — 54 checks: team-less start, team creation, sprint wizard, task ownership blocks (lead cannot move another assignee’s task; assignee can move their own), reviewer visibility (lead and supervisor can review teammates), self-review guard on the lead developer’s own plan, developer Approvals nav/page removal, lead Planning/My tasks access, and reset; 0 page errors
- `npm run qa:teams` — 23 checks across Workspace, two separate teams, active-team switching, isolated boards, team headers, shared membership and persona scoping; 0 page errors
- `npm run qa:timeline` — 26 checks across navigation swap, phase creation with Fill for me, automatic current-phase email, future phases, highlights, manual phase email, edit, developer read-only view, supervisor management, and per-team isolation; 0 page errors
- `npm run qa:autofill` — 46 checks covering Fill for me on team creation, invites, the sprint wizard with lead developer, task, commitment, developer approval request from their own task, retrospective and weekly reflection; 0 page errors
- `npm run qa:tour` — 14 dark-mode empty-state screenshots at 1440×1000, 390×844 and open mobile nav; 0 console errors
- `npm run qa:theme` — 7 checks for default theme, legacy-key cleanup, team-first fresh state, toggle, persistence and switch-back; 9 light-mode screenshots; 0 console errors

52 screenshots live in [`client/qa/screens`](client/qa/screens): the first-run journey (`empty-01` … `empty-10`), multi-team workspace and switching (`teams-01` … `teams-05`), the timeline journey (`timeline-01` … `timeline-05`), the Fill for me drafts (`autofill-01` … `autofill-09`), the empty dark tour (`empty-tour-*`) and the light-mode set (`light-empty-*`).

## Backend (FastAPI)

`server/` holds the FastAPI + PostgreSQL service for ERGON: Elysiaa SSO (Zitadel OIDC PKCE) sign-in with local roles, server-side sessions, teams, sprints, tasks, blockers, weekly plans and reflections, approvals, retrospectives, timeline phases with real email, XP, badges, streaks and notifications. The Next.js client is wired to it: `/api/*` is rewritten to FastAPI, `client/proxy.ts` guards routes, and `client/lib/store.ts` is server-backed.

- Environment and run guide: [`config.md`](config.md)
- Server rules for agents: [`AGENTS.md`](AGENTS.md)
- Quick start: copy `server/.env.example` to `server/.env`, fill it in, run `npm run setup`, `uv run --directory server alembic upgrade head`, then `npm run dev` (starts API on `:8000` and client on `:3000` together).
- Open <http://localhost:3000>: signed-out visitors go to `/login` and continue with Elysiaa SSO. The first sign-in to an empty workspace becomes Lead Developer.
- `GET /api/bootstrap` returns the client's `AppData` shape scoped to the signed-in user's teams; the store refetches it after every mutation.
- The old Playwright scripts (`npm run qa:*`) still drive the previous localStorage prototype and will need updating to the API-backed flows.

## Path to production

1. Replace store actions with typed API calls against a FastAPI service; the types in `client/lib/types.ts` map to PostgreSQL entities in the brief, with `team_id` on sprints, memberships, timeline phases, timeline emails, XP, badges, streaks and activity.
2. Add `server/` with SQLModel/SQLAlchemy models, Alembic migrations, Pydantic schemas, services and routers, including active-team authorization on every read and write.
3. Introduce TanStack Query for server state while keeping pure selectors in `lib/domain.ts`.
4. Add Zitadel OIDC and map organization/app roles (`lead`, `supervisor`, `developer`) plus per-team membership to the permission map; replace the “View as” switch with real sessions.
5. Move notifications, reminders, timeline phase emails and XP side effects into transactional service/job functions, retaining the idempotency keys used here. A scheduler would send phase emails at each phase start date.
6. Replace deterministic **Fill for me** drafts with an audited suggestion service if the product later wants real generation; keep the “fill empty fields only, user confirms” contract.

## Design notes

- **Dark (Night Shift):** canvas `#090D0C`, surface `#101614`, raised `#151D1A`, ink `#EFF4F0`, accent `#8DE2B0`, tint overlays in white alpha.
- **Light (Daylight):** canvas `#F5F4EF`, surface `#FFFFFF`, raised `#FBFAF7`, ink `#141B17`, accent `#157A54`, secondary text `#4F5C55`.
- **Type:** Instrument Sans for the whole interface; JetBrains Mono only for keys, dates and a few raw numbers.
- **Geometry:** 14px panels, 8px controls, hairline borders, minimal elevation, no gradient heroes or glass effects.
- **Theming:** CSS variables drive every colour, overlay, shadow, ring and native control. The toggle sets `data-theme` on `<html>`; the theme is applied before first paint and stored separately from workspace data.
- **Dialogs:** Radix Dialog is positioned with CSS `translate`; the entrance keyframes animate only opacity and scale so centring is never doubled. The sprint wizard is a flex column with a fixed header, step rail, helper strip and footer around one `overscroll-contain` scrolling body.
- **Team context:** the top-bar switcher is the single persistent indicator of the active team; Workspace is the directory, and the Board eyebrow repeats the team name next to the sprint. Active cards use a mint outline and badge, not colour-only status.
- **Ownership cues:** tasks you cannot move look normal when opened but drop the drag handle, replace the column dropdown with a status pill plus an “Only {assignee} can move this task” note, and explain the block in the move menu. Approvals disappears from the developer’s sidebar and mobile nav rather than showing a dead item.
- **Timeline:** a two-card “Where we are now / Highlighted focus” band above a date-ordered phase rail. Hinted statuses use text plus colour (Completed / Now / Upcoming), the current phase gets mint accent and progress, and the highlighted phase gets amber accent and a star. The overall roadmap bar carries a Today marker.
- **Fill for me strip:** a mint-tinted helper band at the top of a form with a single secondary button; it never auto-submits, never overwrites typed values and explains that in its helper text.
- **Signature details:** the seven-day Week Rhythm strip and the Responsibility → Commitment → Task thread on task detail.
- **Restraint:** no leaderboards, no confetti, no page-load animation cascade; motion only explains a user action.
