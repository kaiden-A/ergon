# ERGON client

The Next.js 16 mockup for **ERGON** — a developer autonomy and execution platform.

See the [root README](../README.md) for the first-run walkthrough, screens, architecture notes and QA commands.

```bash
npm run dev      # http://localhost:3000
npm run build
npm run lint
npm run typecheck
npm run qa:flow
npm run qa:teams
npm run qa:timeline
npm run qa:autofill
npm run qa:tour
npm run qa:theme
```

The app starts as an **empty workspace** with one bootstrap **Lead Developer** (`Lead Developer`, `lead@ergon.local`) and **no teams yet**. Create the first team from **Workspace** or the Overview guide, then invite a supervisor and developers, create the first sprint, plan the week as a developer or lead developer, and review as a lead developer or supervisor. Normal developers have no Approvals page; they raise approval requests from their own task or an approved plan.

**Task ownership:** only the assignee can move a task to another column. Unassigned tasks can only be moved by a lead developer. Non-assignees get no drag handle, no move menu actions and no status selector in the task sheet.

**Timeline** is the shared six-month roadmap in the main nav, shaped by the lead developer and supervisor. Everyone can see the current phase, the highlighted focus and phase emails. Weekly **Planning** stays available to lead developers and developers from the **Open planning** button on Overview (or `/planning`).

**Workspace** lists every team you have, **New team** adds another, and the top-bar team switcher shows which team is active on Board, Timeline, Approvals, Insights and everywhere else. Most creation forms include **Fill for me** to draft empty boxes.

All data lives in browser `localStorage` (`ergon-mock-v7`); **Reset workspace** returns to the team-less empty state. The sun/moon button in the top bar switches between Night Shift (dark) and Daylight (light).
