import { chromium } from "playwright";
import { launchOptions } from "./lib/browser.mjs";

const base = process.env.BASE_URL ?? "http://localhost:3000";

const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

// A version-1 workspace saved by the previous build: Administrator role, admin team lead.
await context.addInitScript(() => {
  try {
    window.localStorage.setItem(
      "ergon-mock-v3",
      JSON.stringify({
        state: {
          demoNow: "2027-01-04T09:40:00",
          currentUserId: "usr_admin",
          team: { id: "team_default", name: "Legacy Team", description: "" },
          users: [
            {
              id: "usr_admin",
              name: "Workspace Admin",
              email: "admin@ergon.local",
              role: "admin",
              title: "Administrator",
              avatarTone: "mint",
              timezone: "Asia/Kuala_Lumpur",
              notificationPrefs: { inApp: true, emailDigest: false },
            },
            {
              id: "usr_existing_supervisor",
              name: "Farah Advisor",
              email: "farah@example.com",
              role: "supervisor",
              title: "Faculty Advisor",
              avatarTone: "sky",
              timezone: "Asia/Kuala_Lumpur",
              notificationPrefs: { inApp: true, emailDigest: false },
            },
          ],
          teamMembers: [
            { id: "tm_admin", teamId: "team_default", userId: "usr_admin", teamRole: "admin", joinedAt: "2027-01-04" },
            { id: "tm_sup", teamId: "team_default", userId: "usr_existing_supervisor", teamRole: "lead", joinedAt: "2027-01-04" },
          ],
        },
        version: 1,
      }),
    );
  } catch {}
});

const page = await context.newPage();
const errors = [];
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(`console: ${message.text()}`);
});

function ok(condition, message) {
  if (!condition) throw new Error(`FAILED: ${message}`);
  console.log(`ok - ${message}`);
}

async function settle() {
  await page.waitForSelector("main#main-content", { timeout: 15000 });
  await page.waitForTimeout(600);
}

await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
await settle();

let main = await page.locator("main").innerText();
ok(main.includes("Delivery overview"), "Migrated project manager lands on the delivery overview");
ok((await page.getByRole("button", { name: "Switch persona" }).innerText()).includes("Project Manager"), "Legacy Workspace Admin is shown as Project Manager");
const nav = (await page.locator('nav[aria-label="Primary navigation"] a').allInnerTexts()).join(" ");
ok(nav.includes("Insights") && !nav.includes("Approvals"), "Migrated admin gets project-manager navigation");

await page.getByRole("button", { name: "Switch persona" }).click();
const menuText = (await page.getByRole("menu").innerText()).replace(/\s+/g, " ");
ok(menuText.includes("Farah Advisor") && menuText.includes("SUPERVISOR"), "Existing supervisor is preserved");
ok(menuText.includes("Project Manager") && menuText.includes("PROJECT MANAGER"), "Legacy admin is mapped to project manager");
await page.keyboard.press("Escape");

await page.goto(`${base}/settings?tab=team`, { waitUntil: "domcontentloaded" });
await settle();
main = await page.locator("main").innerText();
ok(main.includes("Legacy Team") && main.includes("Farah Advisor"), "Existing team profile and members survive migration");
ok(main.includes("Project managers") && main.includes("Supervisors"), "Team counts use the new role model");

const stored = await page.evaluate(() => {
  const raw = window.localStorage.getItem("ergon-mock-v3");
  return raw ? JSON.parse(raw) : null;
});
ok(stored?.version === 2, "Persisted workspace is upgraded to schema version 2");
ok(
  stored?.state?.users?.every((user) => user.role !== "admin") &&
    stored?.state?.users?.some((user) => user.role === "pm"),
  "No legacy admin role remains in storage",
);
ok(
  stored?.state?.teamMembers?.find((member) => member.userId === "usr_existing_supervisor")?.teamRole === "member",
  "Supervisor team membership is no longer labelled team lead",
);

console.log(`\nErrors captured: ${errors.length}`);
for (const error of errors) console.log(error);
await browser.close();
