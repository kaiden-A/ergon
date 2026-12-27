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

async function switchPersona(name) {
  await page.getByRole("button", { name: "Switch persona" }).click();
  await page.getByRole("menuitem", { name: new RegExp(name) }).click();
  await page.waitForTimeout(650);
}

async function teamTriggerLabel() {
  return (await page.getByRole("button", { name: /Switch team\. Current team:/ }).innerText()).replace(/\s+/g, " ").trim();
}

async function createTeam({ name, description }) {
  await page.getByRole("button", { name: "New team" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor({ state: "visible" });
  await dialog.getByLabel("Team name").fill(name);
  await dialog.getByLabel("Description").fill(description);
  await dialog.getByRole("button", { name: "Create team" }).click();
  await dialog.waitFor({ state: "detached" });
  await page.waitForTimeout(500);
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

// 1. Workspace tab exists and starts with no teams
await goto("/");
const nav = (await page.locator('nav[aria-label="Primary navigation"] a').allInnerTexts()).join(" ");
ok(nav.includes("Workspace") && nav.includes("Board"), "Workspace tab is in the primary navigation");
await goto("/workspace");
let main = await page.locator("main").innerText();
ok(main.includes("Your teams.") && main.includes("Create your first team."), "Workspace tab starts with an empty teams directory");
await shot("teams-01-workspace-empty");

// 2. Create Alpha team and give it people, a sprint and a task
await createTeam({ name: "Alpha Product Team", description: "Build the member portal." });
main = await page.locator("main").innerText();
ok(main.includes("Alpha Product Team") && main.includes("Active"), "New team appears in Workspace as the active team");
ok((await teamTriggerLabel()).includes("Alpha Product Team"), "Team switcher shows the active team");

await goto("/settings?tab=team");
ok((await page.locator("main").innerText()).includes("Alpha Product Team"), "Team settings follows the active team");
await invite({ name: "Ziqry Hakim", email: "ziqry@example.com", title: "Team Advisor", role: "supervisor" });
await invite({ name: "Aisyah Rahman", email: "aisyah@example.com", title: "Frontend Developer", role: "developer" });

await goto("/board?newSprint=1");
let dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await dialog.getByLabel("Sprint name").fill("Sprint 01 — Alpha Launch");
await dialog.getByRole("textbox", { name: "Objective 1", exact: true }).fill("Alpha portal is live on staging");
await dialog.getByRole("button", { name: "Continue" }).click();
const sprintResponsibilities = dialog.getByLabel("Responsibility");
const sprintResponsibilityCount = await sprintResponsibilities.count();
for (let index = 0; index < sprintResponsibilityCount; index += 1) {
  await sprintResponsibilities
    .nth(index)
    .fill(index === 0 ? "Feature delivery" : "Frontend development");
}
await dialog.getByRole("button", { name: "Continue" }).click();
await dialog.getByRole("button", { name: "Create sprint" }).click();
await page.waitForTimeout(800);

await page.getByRole("button", { name: "Add task" }).first().click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await dialog.getByLabel("Title").fill("Alpha onboarding task");
await dialog.locator("#new-task-assignee").selectOption({ label: "Aisyah Rahman · Frontend Developer" });
await dialog.getByRole("button", { name: "Add task" }).click();
await page.waitForTimeout(600);
dialog = page.getByRole("dialog");
await dialog.getByRole("button", { name: "Close", exact: true }).last().click();
await dialog.waitFor({ state: "detached" });
ok((await page.locator("main").innerText()).includes("Alpha onboarding task"), "Alpha team has its own board task");

// 3. Create a second team; it becomes active with its own empty board
await goto("/workspace");
await createTeam({ name: "Events Platform Team", description: "Run campus events and registrations." });
main = await page.locator("main").innerText();
ok(main.includes("Alpha Product Team") && main.includes("Events Platform Team"), "Workspace lists every team in the workspace");
const alphaCard = page.locator('article[aria-label="Alpha Product Team team"]');
const eventsCard = page.locator('article[aria-label="Events Platform Team team"]');
ok((await alphaCard.innerText()).includes("S01"), "Alpha card shows its own active sprint");
ok((await eventsCard.innerText()).includes("Active") && (await eventsCard.innerText()).includes("None"), "Events team is active with no sprint yet");
ok((await alphaCard.getByRole("button", { name: "Make active & open board" }).count()) === 1, "Inactive teams can be made active from their card");
await shot("teams-02-workspace-multi");

await eventsCard.getByRole("button", { name: "Open board" }).click();
await settle(600);
main = await page.locator("main").innerText();
ok((await teamTriggerLabel()).includes("Events Platform Team"), "Board top bar names the active team");
ok(main.includes("Sprint board · Events Platform Team") && main.includes("No sprints yet"), "Board header names the team and shows its empty state");
ok(!main.includes("Alpha onboarding task"), "Events board does not show Alpha team work");
await shot("teams-03-board-team-b");

// 4. Switching teams in the top bar changes the board in place
await page.getByRole("button", { name: /Switch team\. Current team:/ }).click();
const menuText = (await page.getByRole("menu").innerText()).replace(/\s+/g, " ");
ok(menuText.includes("Alpha Product Team") && menuText.includes("Events Platform Team"), "Team switcher lists all teams");
await shot("teams-04-team-switcher", false);
await page.getByRole("menuitem", { name: /Alpha Product Team/ }).click();
await page.waitForTimeout(800);
main = await page.locator("main").innerText();
await page.waitForTimeout(4200);
await shot("teams-05-board-team-a");
ok((await teamTriggerLabel()).includes("Alpha Product Team"), "Team switcher updates to the selected team");
ok(main.includes("Alpha Product Team") && main.includes("S01"), "Board header points at the selected team and sprint");
ok(main.includes("Alpha onboarding task"), "Switching to Alpha shows Alpha's board task");
ok(!main.includes("Events Platform Team"), "Alpha board does not show Events team work");

// 5. Add an existing workspace member to the second team and check persona scoping
await page.getByRole("button", { name: /Switch team\. Current team:/ }).click();
await page.getByRole("menuitem", { name: /Events Platform Team/ }).click();
await page.waitForTimeout(700);
await goto("/settings?tab=team");
await invite({ name: "Aisyah Rahman", email: "aisyah@example.com", title: "Frontend Developer", role: "developer" });
main = await page.locator("main").innerText();
ok(main.includes("Aisyah Rahman") && main.includes("Events Platform Team"), "An existing developer can be added to another team without a duplicate account");

await goto("/workspace");
ok((await eventsCard.innerText()).includes("2"), "Events team member count includes the shared developer");

await switchPersona("Ziqry Hakim");
ok((await teamTriggerLabel()).includes("Alpha Product Team"), "Supervisor lands on a team they belong to");
await page.getByRole("button", { name: /Switch team\. Current team:/ }).click();
const supervisorMenu = (await page.getByRole("menu").innerText()).replace(/\s+/g, " ");
ok(supervisorMenu.includes("Alpha Product Team") && !supervisorMenu.includes("Events Platform Team"), "Supervisor only sees teams they belong to");
await page.keyboard.press("Escape");
await goto("/workspace");
main = await page.locator("main").innerText();
ok(main.includes("Alpha Product Team") && !main.includes("Events Platform Team"), "Workspace tab is scoped to the teams a person belongs to");

console.log(`\nPage errors captured: ${errors.length}`);
for (const error of errors) console.log(error);
await browser.close();
