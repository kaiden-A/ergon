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
npm run qa:autofill
npm run qa:tour
npm run qa:theme
```

The app starts as an **empty workspace** with one bootstrap **Project Manager** (`Project Manager`, `pm@ergon.local`) and **no teams yet**. Create the first team from **Workspace** or the Overview guide, then invite a supervisor and developers, create the first sprint as the PM, switch users from **View as**, let developers plan, and let the supervisor review and approve.

**Workspace** lists every team you have, **New team** adds another, and the top-bar team switcher shows which team is active on Board, Planning, Approvals, Insights and everywhere else. Most creation forms include **Fill for me** to draft empty boxes.

All data lives in browser `localStorage` (`ergon-mock-v5`); **Reset workspace** returns to the team-less empty state. The sun/moon button in the top bar switches between Night Shift (dark) and Daylight (light).
