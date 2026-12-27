# ERGON client

The Next.js 16 mockup for **ERGON** — a developer autonomy and execution platform.

See the [root README](../README.md) for the first-run walkthrough, screens, architecture notes and QA commands.

```bash
npm run dev      # http://localhost:3000
npm run build
npm run lint
npm run typecheck
npm run qa:flow
npm run qa:tour
npm run qa:theme
npm run qa:migrate
```

The app starts as an **empty workspace** with one bootstrap **Project Manager** (`Project Manager`, `pm@ergon.local`). Invite a supervisor and developers from **Settings → Team**, create the first sprint as the PM, switch users from **View as** in the top right, let developers plan, and let the supervisor review and approve. All data lives in browser `localStorage`; use **Reset workspace** to return to the empty state. The sun/moon button in the top bar switches between Night Shift (dark) and Daylight (light).
