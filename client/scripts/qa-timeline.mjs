import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { launchOptions } from "./lib/browser.mjs";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const outDir = path.resolve("qa/screens");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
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

async function settle(ms = 450) {
  await page.waitForSelector("main#main-content", { timeout: 15000 });
  await page.waitForTimeout(ms);
}

async function goto(route) {
  await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
  await settle();
}

async function shot(name, fullPage = true) {
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage });
  console.log(`saved ${name}.png`);
}

async function toastText() {
  await page.waitForTimeout(350);
  return (await page.locator(".glass-toast p").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
}

async function switchPersona(name) {
  await page.getByRole("button", { name: "Switch persona" }).click();
  await page.getByRole("menuitem", { name: new RegExp(name) }).click();
  await page.waitForTimeout(650);
}

async function invite({ name, email, title, role }) {
  await page.getByRole("button", { name: "Invite member" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.getByLabel("Full name").fill(name);
  await dialog.getByLabel("Email").fill(email);
  await dialog.getByLabel("Role / title").fill(title);
  await dialog.getByLabel("ERGON role").selectOption(role);
  await dialog.getByRole("button", { name: "Add member" }).click();
  await dialog.waitFor({ state: "detached" });
  await page.waitForTimeout(300);
}

// Setup: create a team and invite a supervisor and developer
await goto("/settings?tab=team");
await page.getByLabel("Team name").fill("Alpha Product Team");
await page.getByLabel("Description").fill("Build the member portal.");
await page.getByRole("button", { name: "Create team" }).click();
await page.waitForTimeout(700);
await invite({ name: "Ziqry Hakim", email: "ziqry@example.com", title: "Team Advisor", role: "supervisor" });
await invite({ name: "Aisyah Rahman", email: "aisyah@example.com", title: "Frontend Developer", role: "developer" });

// 1. Timeline is the shared roadmap in navigation; weekly Planning stays accessible from Overview
const nav = (await page.locator('nav[aria-label="Primary navigation"] a').allInnerTexts()).join(" ");
ok(nav.includes("Timeline") && !nav.includes("Planning"), "Timeline replaces Planning in the primary navigation");

await goto("/timeline");
let main = await page.locator("main").innerText();
ok(main.includes("Shared roadmap") && main.includes("No timeline yet"), "Timeline starts empty for the active team");
await shot("timeline-01-empty");

// 2. Add the first phase; it is current, highlighted, and emails the team automatically
await page.getByRole("button", { name: "Add first phase" }).click();
let dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await dialog.getByLabel("Phase title").fill("Phase 1 · Foundation");
await dialog.getByLabel("What happens in this phase?").fill("Stand up the workspace and deliver the first usable board.");
await dialog.getByRole("switch", { name: "Highlight this phase for everyone" }).click();
await dialog.getByRole("button", { name: "Add phase" }).click();
await dialog.waitFor({ state: "detached" });
let toast = await toastText();
ok(toast.includes("Phase email sent to 3 teammates"), "Adding a current phase emails the whole team");
main = await page.locator("main").innerText();
ok(main.includes("Where we are now") && main.includes("Phase 1 · Foundation"), "Current phase is shown in Where we are now");
ok(main.includes("Highlighted focus") && main.includes("Pinned by the team"), "Highlighted phase is shown as the team focus");
await shot("timeline-02-first-phase");
ok(
  main.includes("Phase 1 · Foundation runs") && /3 recipients/i.test(main),
  "Phase email is recorded in the sent log with recipients",
);

// 3. Add future phases; no automatic email until they become current
for (const expected of ["Phase 2 · Core Build", "Phase 3 · Launch & Handover"]) {
  await page.getByRole("button", { name: "Add phase" }).first().click();
  dialog = page.getByRole("dialog");
  await dialog.waitFor({ state: "visible" });
  const isoDay = (offset) => {
    const day = new Date();
    day.setDate(day.getDate() + offset);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  };
  const futureIndex = ["Phase 2 · Core Build", "Phase 3 · Launch & Handover"].indexOf(expected);
  await dialog.getByLabel("Phase title").fill(expected);
  await dialog.getByLabel("What happens in this phase?").fill("Keep the roadmap moving.");
  await dialog.getByLabel("End date").fill(isoDay(100 + futureIndex * 45));
  await dialog.getByLabel("Start date").fill(isoDay(56 + futureIndex * 45));
  await dialog.getByRole("button", { name: "Add phase" }).click();
  await dialog.waitFor({ state: "detached" });
  await page.waitForTimeout(500);
}
main = await page.locator("main").innerText();
ok(main.includes("3 phases") && main.includes("Phase 3 · Launch & Handover"), "Three phases form the six-month roadmap");
ok(/1 sent/i.test(main), "Future phases do not send their email early");
ok(main.includes("Phase 2 · Core Build") && main.includes("Upcoming"), "Future phases are marked Upcoming");
await shot("timeline-03-roadmap");

// 4. Move the highlight from phase 1 to phase 2
const phase2Card = page.locator('article[aria-label="Phase 2 · Core Build phase"]');
await phase2Card.getByRole("button", { name: "Highlight", exact: true }).click();
await page.waitForTimeout(500);
ok((await page.locator('button[aria-pressed="true"]').count()) === 1, "Only one phase can be highlighted at a time");
const highlightBanner = await page.locator('section[aria-label="Where the team is now"]').innerText();
ok(highlightBanner.includes("Phase 2 · Core Build") && highlightBanner.includes("Pinned by the team"), "Highlight moves to the chosen phase for everyone");
main = await page.locator("main").innerText();
ok(main.includes("Where we are now") && main.includes("Phase 1 · Foundation"), "Where we are now still tracks the real current phase");
await shot("timeline-04-highlight-moved");

// 5. Send a phase email manually and edit a phase
await phase2Card.getByRole("button", { name: "Email phase" }).click();
toast = await toastText();
ok(toast.includes("Phase email logged for 3 teammates"), "Email phase logs a reminder for the whole team");
await page.waitForTimeout(500);
main = await page.locator("main").innerText();
ok(/2 sent/i.test(main) && main.includes("Phase 2 · Core Build runs"), "Manual phase email appears in the sent log");
await phase2Card.getByRole("button", { name: "Edit" }).click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await dialog.getByLabel("What happens in this phase?").fill("Core build updated with the team review cadence.");
await dialog.getByRole("button", { name: "Save phase" }).click();
await dialog.waitFor({ state: "detached" });
await page.waitForTimeout(400);
ok((await page.locator("main").innerText()).includes("Core build updated with the team review cadence."), "Lead developer can edit a phase");

// 6. Everyone can see the timeline; only lead developer and supervisor can shape it
await switchPersona("Aisyah Rahman");
await goto("/timeline");
main = await page.locator("main").innerText();
ok(main.includes("Where we are now") && main.includes("Phase 2 · Core Build") && main.includes("Highlighted focus"), "Developer sees the shared timeline, current phase and highlight");
ok((await page.getByRole("button", { name: "Add phase" }).count()) === 0, "Developer has no Add phase button");
ok((await page.getByRole("button", { name: "Email phase" }).count()) === 0, "Developer cannot send phase emails");
ok((await page.getByRole("button", { name: "Edit", exact: true }).count()) === 0, "Developer cannot edit phases");
await shot("timeline-05-developer-view");

await switchPersona("Ziqry Hakim");
await goto("/timeline");
ok((await page.getByRole("button", { name: "Add phase" }).count()) === 1, "Supervisor can shape the timeline too");
ok((await page.getByRole("button", { name: "Email phase" }).count()) === 3, "Supervisor can send phase emails");

// 7. Timelines are separate per team
await switchPersona("Lead Developer");
await goto("/workspace");
await page.getByRole("button", { name: "New team" }).first().click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await dialog.getByLabel("Team name").fill("Events Platform Team");
await dialog.getByLabel("Description").fill("Run campus events.");
await dialog.getByRole("button", { name: "Create team" }).click();
await dialog.waitFor({ state: "detached" });
await page.waitForTimeout(500);
await goto("/timeline");
main = await page.locator("main").innerText();
ok(main.includes("Events Platform Team · Shared roadmap") && main.includes("No timeline yet"), "A second team starts with its own empty timeline");
ok(!main.includes("Phase 1 · Foundation"), "Another team's phases do not leak into this timeline");

console.log(`\nPage errors captured: ${errors.length}`);
for (const error of errors) console.log(error);
await browser.close();
