# ERGON — Define the destination. Own the journey. Deliver together.

An interactive, frontend-only **Next.js mockup** of ERGON: a developer autonomy and execution platform built for student-union developer teams.

ERGON starts as an **empty workspace with one bootstrap Project Manager and no teams**. There is no pre-filled team, sprint, task, plan, person, approval, notification, XP or history. The first step is creating a team; invitations and boards open after that.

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
| `npm run qa:flow` | First-run journey: create team → invite team → PM creates sprint → task → developer plans → supervisor approves → role checks → reset |
| `npm run qa:teams` | Multi-team journey: Workspace directory, creating a second team, active-team switcher, isolated boards, shared members and persona scoping |
| `npm run qa:autofill` | Every **Fill for me** draft: team, invite, sprint wizard, task, commitment, approval request, retrospective, and weekly reflection |
| `npm run qa:tour` | Capture empty-state screens in dark mode |
| `npm run qa:theme` | Verify dark/light toggle, legacy-key cleanup, and capture light-mode screens |

The QA scripts use Playwright, run in a throwaway browser profile, and need the dev server running. Set `CHROMIUM_PATH` if you want to point them at a specific Chromium.

## The empty workspace

- **Bootstrap project manager:** `Project Manager` (`pm@ergon.local`), the only account on first load. No teams exist yet.
- **Empty by default:** no teams, memberships, sprints, responsibilities, plans, commitments, tasks, approvals, blockers, reviews, notifications, retrospectives, activity, XP, badges or streaks.
- **Create team first:** the first step is **Create your team** (Workspace tab, Overview guide, or Settings → Team). You become its team lead. Invitations are locked until a team exists.
- **Configuration, not demo content:** the six badge definitions, five team achievements, reminder rules and XP rules are defaults so the system can work once you add people. The level thresholds are fixed.
- **Mock clock:** starts Monday 4 January 2027, 09:40 and advances one minute per write. The first sprint wizard pre-fills its dates from this clock.
- **Storage:** workspace data lives in `localStorage` under `ergon-mock-v5`. Earlier builds’ keys (`ergon-mock-v1`, `ergon-mock-v2`, `ergon-mock-v3`, `ergon-mock-v4`, `ergon-theme`) are removed on load, so the workspace starts clean. Nothing is stored on the server.
- **Reset workspace:** avatar menu → **Reset workspace**, or **Reset** in the sidebar footer. This removes every team, membership, sprint and artifact, and returns to the original team-less empty workspace. The light/dark preference is kept.
- **View as:** the avatar menu lists only real users in this workspace. Before inviting anyone, it shows only `Project Manager`.

## Workspace, teams and context

- **Workspace tab (`/workspace`)** is the home for every team you have. Each card shows the team name, purpose, active sprint, member counts, board task progress and member avatars. Cards also show which team is active.
- **Create as many teams as you need.** A project manager can create a new team from Workspace. The new team becomes active and starts with its own empty board, people and sprints.
- **The active team is always visible.** A team switcher sits in the top bar on every page, showing the current team name. Opening it lists all teams you belong to (all teams for a PM), their member counts, and a link back to Workspace.
- **Board knows its team.** The Board eyebrow starts with the active team name, for example `Alpha Product Team · S01 · 4–17 Jan 2027`. Switching teams from the top bar updates the Board in place and loads that team’s sprints and tasks only.
- **Everything follows the active team:** people, sprints, responsibilities, tasks, weekly plans, commitments, approvals, blockers, retrospectives, insights, team achievements, XP, badges and activity.
- **Team settings follow the active team too.** Settings → Team edits the active team’s name and purpose, lists its members, and invites people into it. To edit another team, switch to it from the top bar.
- **Shared people:** a developer or supervisor can belong to more than one team. Inviting an existing workspace email to another team adds a membership without creating a duplicate account; their workspace role stays the same. Supervisors and developers only see teams they belong to.
- **Switch persona:** changing persona in the top-right menu lands on a team that persona belongs to. The PM sees every team.

![Workspace with two teams](client/qa/screens/teams-02-workspace-multi.png)

## Fill for me — prototype autofill

Most creation forms include a **Fill for me** helper (the wand button in the mint-tinted strip). It drafts sensible sample content straight into the boxes so you can skip typing:

- **Create team / New team / Team profile** — team name and purpose, using a different suggestion when earlier suggested names are taken.
- **Invite member** — name, email and title matched to the selected role.
- **New sprint wizard** — sprint name, description, two objectives, and each developer’s responsibility, summary and expectations. Sprint numbering is per team, so every team starts at `S01`.
- **Add task** — title, description, assignee, linked responsibility, sprint objective and a due date inside the sprint.
- **Weekly commitment** — commitment, expected outcome, context notes, effort estimate and responsibility link.
- **New approval request** — title, proposal, reason, expected impact, estimated effort, and a related task when opened from a task.
- **Start retrospective** — summary, what worked, what didn’t, and experiments.
- **Weekly reflection** — notes for every unfinished commitment, the three reflection answers, and carry-forward for unfinished work.

Rules it follows:

- It fills **only empty fields**; anything you already typed is preserved.
- Every filled value stays editable, and you always press **Save / Create / Send** yourself.
- Nothing calls an external AI service. The drafts are deterministic prototype content in `client/lib/drafts.ts`.

![Fill for me drafting the sprint wizard](client/qa/screens/autofill-03-sprint-step-1.png)

## Build it from scratch

1. **Start as Project Manager.** Overview shows a three-step “Your workspace is empty” guide: create your team, invite your people, create the first sprint. No team exists yet.
2. **Create your team.** Choose **Create your team** on Overview, open the **Workspace** tab, or use **Settings → Team**. Give the team a name and a one-line purpose, or press **Fill for me**, then **Create team**. You become the team lead; Workspace and the top-bar switcher now show it as active.
3. **Invite your team.** Open **Settings → Team** (or the active team’s **Team settings** from Workspace). **Invite member** is now available. Add at least one **Supervisor** (non-technical oversight and approvals) and one or more **Developers**.
4. **Create the first sprint.** As PM, choose **Create first sprint** in the guide or **New sprint** on the Board or Overview. Name it, set dates, define outcome-shaped objectives, then assign each developer a responsibility. Creating the first sprint opens it as `S01` for that team. The wizard footer stays pinned while only the step body scrolls, including in short browser windows.
5. **Add the first tasks.** On the Board, use **Add task** or a column’s `+`. Drag cards across the five columns or use a card’s move menu. Open a task for its thread, subtasks, links, blockers and updates. The Board eyebrow and top-bar switcher both name the active team.
6. **Plan the week.** Switch to a developer through **View as**. **My tasks** (`/my-tasks`) shows responsibilities and active work for the active team. **Planning** starts as Not started: add commitments with an expected outcome, then submit for review.
7. **Review and approve.** Switch to the supervisor. **Approvals** holds the submitted plan; approve it or request changes with a note. The supervisor can also decide approval requests, follow **Insights**, and see the plan on the read-only **Board**. A supervisor cannot create sprints, edit tasks, or open team settings.
8. **Keep delivery moving.** Switch back to the PM. Overview shows the delivery summary and anything waiting with the supervisor; **Board** is fully editable, blockers route to the PM by default, **Insights** begins filling as the team plans and delivers, and **Achievements** tracks shared wins. Approvals stay out of the PM’s navigation and route-guarded.
9. **Add another team.** Open **Workspace → New team**. Name it (and optionally fill it for yourself). The new team becomes active, appears alongside your first team in Workspace and the top-bar switcher, and starts with its own empty board. Invite people to it from Settings → Team, or add existing workspace members by email.
10. **Configure the workspace.** As PM, Settings covers team creation/editing, people, notification schedules, sprint defaults, XP rules and levels, and the role/permission matrix. Light and dark themes toggle from the top bar.

Because the week is mapped to the mock clock, the weekly reflection opens only after a plan week has ended; the weekly planning, task, approval, blocker, sprint and XP loops are all usable immediately.

## What’s inside

| Area | Capabilities |
| --- | --- |
| **Workspace** | All teams you have as cards: name, purpose, active sprint, member counts, task progress, avatars, Active badge, **New team**, **Team settings**, **Open board** / **Make active & open board** |
| **Overview** | Role-aware: delivery overview, team-creation guide and supervisor queue summary for PMs; decision queue and team pulse for supervisors; sprint strip, week rhythm, focus list and activity for developers |
| **My tasks** | `/my-tasks`; developer responsibilities, flattened task list, status changes, blockers, recent updates |
| **Board** | Active team’s sprints only; Backlog, Todo, In progress, In review, Done; PM and developers edit, supervisor reads; drag-and-drop and keyboard move menu; search; filters and objectives; task detail sheet; team name in eyebrow + top bar |
| **Planning** | Developer weekly focus, day ledger, commitments, submit/resubmit, feedback; sprint plan tab; weekly reflection sheet with carry-forward |
| **Approvals** | Supervisor weekly plan reviews and approval requests with decisions and notes; developer’s own plans, requests, and decision history; no PM access; all scoped to the active team |
| **Achievements** | Levels, XP, streaks, badges, team achievements, XP ledger per team; team recognition for supervisors and PMs, never a leaderboard |
| **Insights** | Objectives, planning/reflection participation, unfinished commitments, blockers, work distribution, retrospectives; PM and supervisor |
| **Profiles** | `/team/[userId]` with responsibilities, active tasks, recognition, sprint history, role/access for the active team |
| **Settings** | Profile and notification preferences for everyone; active team creation/editing, members, sprint defaults, XP rules and permission matrix for PMs |
| **Top bar** | Team switcher with active team name, team list with member counts, and link to Workspace; notifications; theme toggle; persona switch |
| **Themes** | **Night Shift** dark and **Daylight** light, toggled from the top bar, persisted, applied before first paint |

### Roles

| Role | Can do | Cannot do |
| --- | --- | --- |
| **Project manager (PM)** | Create teams, switch between all teams, invite people, assign roles, edit team profile, schedules, sprint defaults and XP rules; create sprints, assign responsibilities, edit and move tasks, start retrospectives, and read team insights. | Review weekly plans, decide approval requests, or open Approvals. |
| **Supervisor** | Non-technical oversight: review weekly plans, approve/reject/request changes on plans and approval requests, read team insights, view the board and achievements, and manage their own profile and notification preferences. | Create sprints, edit tasks, open Planning or My tasks, manage people, or change workspace rules. |
| **Developer** | Own weekly plans and reflections, create and move tasks, report and resolve blockers, raise approval requests, view their own approval history, earn XP and badges. | View team insights, manage the workspace, or review another developer’s plan. |

## What is intentionally not here

This is a product mockup, not production infrastructure:

- No FastAPI, PostgreSQL, Alembic or Zitadel. There is no real authentication; “View as” switches between invited users for demo purposes.
- No email delivery, Discord or live GitHub API. PR/design links are attachments.
- No background job runner: reminder schedules are editable configuration, while notifications in the demo are triggered by actions.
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
   │  └─ (app)/                  # shell + routes: /, /workspace, /my-tasks, /board, /planning, /approvals, /insights, /achievements, /settings, /team/[userId]
   ├─ components/
   │  ├─ ui/ common/ shell/ providers/
   │  └─ workspace/ (TeamsView, WorkspaceView) overview/ board/ planning/ approvals/ achievements/ insights/ team/ settings/ tasks/ sprints/
   ├─ lib/
   │  ├─ types.ts                # domain entities
   │  ├─ initial-data.ts         # team-less empty workspace + rule/badge definitions
   │  ├─ store.ts                # Zustand + Immer persisted state and actions
   │  ├─ domain.ts               # pure selectors, active-team scoping and derived signals
   │  ├─ drafts.ts               # deterministic Fill for me content
   │  ├─ permissions.ts          # PM / supervisor / developer capability map
   │  ├─ format.ts, navigation.ts, theme.ts, utils.ts
   ├─ scripts/                   # qa-flow.mjs, qa-teams.mjs, qa-autofill.mjs, qa-tour.mjs, qa-theme.mjs, lib/browser.mjs
   └─ qa/screens/                # screenshots from the latest QA runs
```

### Domain invariants

- **Workspace → teams:** the workspace starts with `teams: []` and `activeTeamId: null`. The PM creates teams; each creation enrolls the PM as team lead and makes the new team active. Resetting the workspace clears all teams.
- **Active-team scoping:** `teamMembers` carry `teamId`; sprints carry `teamId`; tasks, commitments, plans, approvals, blockers and retrospectives scope through their sprint; XP transactions, badges, streaks and activity carry `teamId`. Domain selectors default to `activeTeamId`, so Board, Planning, Approvals, Insights, Achievements and Profiles never mix teams.
- **Membership:** PMs can switch to any team. Supervisors and developers only see and switch between teams they belong to. Inviting an existing workspace user adds a membership in the active team without duplicating the account.
- **Responsibility** (what someone is accountable for), **WeeklyPlan / Commitment** (what they intend to accomplish) and **Task** (work actually done) stay separate. A task may link to a responsibility, objective and weekly commitment.
- **Self-initiated** is an origin marker on a responsibility or task, not a separate workflow.
- **Ordinary work needs no approval.** Approval requests cover scope, significant new features, architecture, cost, production risk or tooling with ongoing maintenance.
- **Separation of duties:** the PM sets up teams and workspace, runs sprints and manages the board; the supervisor independently reviews and approves plans and requests; developers own how the work gets done.
- **XP:** task 30, weekly plan on time 40, weekly review 25, blocker resolved 35, self-started improvement 45, objective shipped 100, sprint finished 80. All are configurable and can be disabled; every award has an idempotency key and existing ledger entries never change. XP and badges are per team.
- **Levels:** Newcomer 0 · Contributor 120 · Builder 300 · Owner 550 · Momentum Maker 850 · Systems Thinker 1200 · Sprint Architect 1650 · ERGON Fellow 2150.
- **No individual leaderboard.** Supervisors see participation and shared outcomes, not ranked XP totals.

## Verification

Last verified in this workspace:

- `npm run lint` — clean
- `npm run typecheck` — clean
- `npm run build` — production build succeeds
- `npm run qa:flow` — 38 checks across the team-less start, team creation before invitations, first sprint, compact dialog layout, task, plan, supervisor approval, role boundaries, insights and reset; 0 page errors
- `npm run qa:teams` — 23 checks across the Workspace tab, two separate teams, active-team switching, isolated boards, team headers, shared membership and persona scoping; 0 page errors
- `npm run qa:autofill` — 44 checks covering Fill for me on team creation, invites, the whole sprint wizard, task, commitment, approval request, retrospective and weekly reflection, including submit and XP; 0 page errors
- `npm run qa:tour` — 13 dark-mode empty-state screenshots at 1440×1000, 390×844 and open mobile nav; 0 console errors
- `npm run qa:theme` — 7 checks for default theme, legacy-key cleanup, team-first fresh state, toggle, persistence and switch-back; 8 light-mode screenshots; 0 console errors

45 screenshots live in [`client/qa/screens`](client/qa/screens): the first-run journey (`empty-01` … `empty-10`), multi-team workspace and switching (`teams-01` … `teams-05`), the Fill for me drafts (`autofill-01` … `autofill-09`), the empty dark tour (`empty-tour-*`) and the light-mode set (`light-empty-*`).

## Path to production

1. Replace store actions with typed API calls against a FastAPI service; the types in `client/lib/types.ts` map to the PostgreSQL entities in the brief, with `team_id` on sprints, memberships, XP, badges, streaks and activity.
2. Add `server/` with SQLModel/SQLAlchemy models, Alembic migrations, Pydantic schemas, services and routers, including active-team authorization on every read and write.
3. Introduce TanStack Query for server state while keeping pure selectors in `lib/domain.ts`.
4. Add Zitadel OIDC and map organization/app roles (`pm`, `supervisor`, `developer`) plus per-team membership to the permission map; replace the “View as” switch with real sessions.
5. Move notifications, reminders and XP side effects into transactional service/job functions, retaining the idempotency keys used here.
6. Replace deterministic **Fill for me** drafts with an audited suggestion service if the product later wants real generation; keep the “fill empty fields only, user confirms” contract.

## Design notes

- **Dark (Night Shift):** canvas `#090D0C`, surface `#101614`, raised `#151D1A`, ink `#EFF4F0`, accent `#8DE2B0`, tint overlays in white alpha.
- **Light (Daylight):** canvas `#F5F4EF`, surface `#FFFFFF`, raised `#FBFAF7`, ink `#141B17`, accent `#157A54`, secondary text `#4F5C55`.
- **Type:** Instrument Sans for the whole interface; JetBrains Mono only for keys, dates and a few raw numbers.
- **Geometry:** 14px panels, 8px controls, hairline borders, minimal elevation, no gradient heroes or glass effects.
- **Theming:** CSS variables drive every colour, overlay, shadow, ring and native control. The toggle sets `data-theme` on `<html>`; the theme is applied before first paint and stored separately from workspace data.
- **Dialogs:** Radix Dialog is positioned with CSS `translate`; the entrance keyframes animate only opacity and scale so centring is never doubled. The sprint wizard is a flex column with a fixed header, step rail, helper strip and footer around one `overscroll-contain` scrolling body.
- **Team context:** the top-bar switcher is the single persistent indicator of the active team; Workspace is the directory, and the Board eyebrow repeats the team name next to the sprint. Active cards use a mint outline and badge, not colour-only status.
- **Fill for me strip:** a mint-tinted helper band at the top of a form with a single secondary button; it never auto-submits, never overwrites typed values and explains that in its helper text.
- **Signature details:** the seven-day Week Rhythm strip and the Responsibility → Commitment → Task thread on task detail.
- **Restraint:** no leaderboards, no confetti, no page-load animation cascade; motion only explains a user action.
