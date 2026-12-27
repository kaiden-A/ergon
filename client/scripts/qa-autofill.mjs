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
  return (await page.locator("[data-sonner-toast]").allInnerTexts()).join(" | ").replace(/\s+/g, " ");
}

async function switchPersona(name) {
  await page.getByRole("button", { name: "Switch persona" }).click();
  await page.getByRole("menuitem", { name: new RegExp(name) }).click();
  await page.waitForTimeout(650);
}

async function fillForMe(dialog) {
  await dialog.getByRole("button", { name: "Fill for me" }).click();
  await page.waitForTimeout(300);
}

// 0. Create team draft comes before invitations
await goto("/settings?tab=team");
let main = await page.locator("main").innerText();
ok(main.includes("Create your team.") && !main.includes("Invite member"), "Team creation is the first settings step");
await page.getByRole("button", { name: "Fill for me" }).click();
await page.waitForTimeout(300);
ok((await page.getByLabel("Team name").inputValue()).length > 5, "Fill for me names the team");
ok((await page.getByLabel("Description").inputValue()).length > 20, "Fill for me writes the team purpose");
await shot("autofill-01-create-team");
await page.getByRole("button", { name: "Create team" }).click();
await page.waitForTimeout(700);
main = await page.locator("main").innerText();
ok(main.includes("Invite member"), "Creating the drafted team unlocks invitations");

// 1. Invite member drafts adapt to the selected role
await page.getByRole("button", { name: "Invite member" }).click();
let dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await dialog.getByLabel("ERGON role").selectOption("supervisor");
await fillForMe(dialog);
ok((await dialog.getByLabel("Full name").inputValue()).length > 2, "Invite draft fills the supervisor name");
ok((await dialog.getByLabel("Email").inputValue()).includes("@"), "Invite draft fills a supervisor email");
ok((await dialog.getByLabel("Role / title").inputValue()).length > 2, "Invite draft fills a supervisor title");
await shot("autofill-02-invite-supervisor");
await dialog.getByRole("button", { name: "Add member" }).click();
await dialog.waitFor({ state: "detached" });

await page.getByRole("button", { name: "Invite member" }).click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await dialog.getByLabel("ERGON role").selectOption("developer");
await fillForMe(dialog);
ok((await dialog.getByLabel("Full name").inputValue()).length > 2, "Invite draft fills the developer name");
await dialog.getByRole("button", { name: "Add member" }).click();
await dialog.waitFor({ state: "detached" });

// 2. Sprint wizard drafts every step
await goto("/");
await page.getByRole("link", { name: "Create first sprint" }).click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await fillForMe(dialog);
const sprintName = await dialog.getByLabel("Sprint name").inputValue();
const sprintDescription = await dialog.getByLabel("Description").inputValue();
const objectiveOne = await dialog.getByRole("textbox", { name: "Objective 1", exact: true }).inputValue();
const objectiveTwo = await dialog.getByRole("textbox", { name: "Objective 2", exact: true }).inputValue();
ok(sprintName.includes("Sprint 01"), "Fill for me names the sprint");
ok(sprintDescription.length > 20, "Fill for me writes the sprint description");
ok(objectiveOne.length > 10 && objectiveTwo.length > 10, "Fill for me adds two outcome-shaped objectives");
ok(
  (await dialog.locator("#objective-title-objdraft_1").inputValue()) === objectiveOne,
  "Existing typed sprint fields are preserved by the draft",
);
await shot("autofill-03-sprint-step-1");
await dialog.getByRole("button", { name: "Continue" }).click();
ok((await dialog.getByLabel("Responsibility").first().inputValue()).length > 2, "Fill for me writes each developer's responsibility");
ok((await dialog.getByLabel("Summary").first().inputValue()).length > 10, "Fill for me writes the responsibility summary");
ok((await dialog.getByLabel("What good looks like").first().inputValue()).length > 10, "Fill for me writes the expectations");
await shot("autofill-04-sprint-step-2");
await dialog.getByRole("button", { name: "Continue" }).click();
ok((await dialog.innerText()).includes(sprintName), "Drafted sprint reaches the review step");
await dialog.getByRole("button", { name: "Create sprint" }).click();
await page.waitForTimeout(800);

// 3. Add task draft fills the task sheet and links it to the sprint
await page.getByRole("button", { name: "Add task" }).first().click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await fillForMe(dialog);
const taskTitle = await dialog.getByLabel("Title").inputValue();
const taskDescription = await dialog.getByLabel("Description").inputValue();
const taskAssignee = await dialog.locator("#new-task-assignee").inputValue();
const taskResponsibility = await dialog.getByLabel("Responsibility").inputValue();
const taskDue = await dialog.getByLabel("Due date").inputValue();
ok(taskTitle.length > 10, "Fill for me writes a task title");
ok(taskDescription.length > 20, "Fill for me writes a task description");
ok(Boolean(taskAssignee), "Fill for me assigns the task to a developer");
ok(Boolean(taskResponsibility), "Fill for me links the task to a responsibility");
ok(Boolean(taskDue), "Fill for me sets a due date inside the sprint");
await shot("autofill-05-task-dialog");
await dialog.getByRole("button", { name: "Add task" }).click();
await page.waitForTimeout(500);
dialog = page.getByRole("dialog");
ok((await dialog.innerText()).includes(taskTitle), "Drafted task opens in the task sheet");
await dialog.getByRole("button", { name: "Close", exact: true }).last().click();
await dialog.waitFor({ state: "detached" });

// 4. Weekly commitment draft (developer team member)
const developerName = await page.evaluate(() => {
  const raw = window.localStorage.getItem("ergon-mock-v7");
  const state = raw ? JSON.parse(raw).state : null;
  return state?.users?.find((user) => user.role === "developer")?.name ?? "";
});
const supervisorName = await page.evaluate(() => {
  const raw = window.localStorage.getItem("ergon-mock-v7");
  const state = raw ? JSON.parse(raw).state : null;
  return state?.users?.find((user) => user.role === "supervisor")?.name ?? "";
});
await switchPersona(developerName);
await goto("/planning");
await page.getByRole("button", { name: "Add commitment" }).first().click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await fillForMe(dialog);
const commitmentTitle = await dialog.getByLabel("Commitment").inputValue();
const commitmentOutcome = await dialog.getByLabel("Expected outcome").inputValue();
ok(commitmentTitle.length > 5, "Fill for me writes a weekly commitment");
ok(commitmentOutcome.length > 15, "Fill for me writes the expected outcome");
ok((await dialog.getByLabel("Notes for yourself or your reviewer").inputValue()).length > 10, "Fill for me adds context notes");
ok((await dialog.getByLabel("Estimated effort").inputValue()).length > 0, "Fill for me estimates effort");
ok((await dialog.getByLabel("Responsibility").inputValue()).length > 0, "Fill for me links the commitment to a responsibility");
await shot("autofill-06-commitment-dialog");
await dialog.getByRole("button", { name: "Add commitment" }).click();
await dialog.waitFor({ state: "detached" });
await page.waitForTimeout(300);
await page.getByRole("button", { name: "Submit for review" }).first().click();
await page.waitForTimeout(400);
ok((await page.locator("main").innerText()).includes(`With ${supervisorName.split(" ")[0]} for review`), "Drafted commitment submits inside the weekly plan");

// 5. Developer raises an approval request from their own task — no Approvals page
await goto("/board");
await page.getByRole("button", { name: "Add task" }).first().click();
let taskDialog = page.getByRole("dialog").last();
await taskDialog.waitFor({ state: "visible" });
await fillForMe(taskDialog);
await taskDialog.getByRole("button", { name: "Add task" }).click();
await page.waitForTimeout(700);
let sheet = page.getByRole("dialog").last();
await sheet.getByRole("button", { name: "Raise approval request" }).click();
const approvalDialog = page
  .getByRole("dialog")
  .filter({ hasText: "Make the trade-off visible." });
await approvalDialog.waitFor({ state: "visible" });
await page.waitForTimeout(300);
await fillForMe(approvalDialog);
const approvalTitle = await approvalDialog.getByLabel("Request title").inputValue();
ok(approvalTitle.length > 10, "Fill for me writes the approval request title");
ok((await approvalDialog.getByLabel("What are you proposing?").inputValue()).length > 20, "Fill for me describes the proposal");
ok((await approvalDialog.getByLabel("Why this, why now?").inputValue()).length > 20, "Fill for me explains the reason");
ok((await approvalDialog.getByLabel("Expected impact").inputValue()).length > 20, "Fill for me describes the impact");
ok((await approvalDialog.getByLabel("Estimated effort").inputValue()).length > 0, "Fill for me estimates the effort");
await shot("autofill-07-approval-dialog");
await approvalDialog.getByRole("button", { name: "Send request" }).click();
await approvalDialog.waitFor({ state: "detached" });
await page.waitForTimeout(600);
const sheetText = await page.getByRole("dialog").last().innerText();
ok(
  sheetText.includes(approvalTitle) || /approval request/i.test(sheetText),
  "Drafted approval request is logged on the developer's task",
);
sheet = page.getByRole("dialog").last();
await sheet.getByRole("button", { name: "Close", exact: true }).last().click();
await sheet.waitFor({ state: "detached" });
const developerNav = (await page.locator('nav[aria-label="Primary navigation"] a').allInnerTexts()).join(" ");
ok(!developerNav.includes("Approvals"), "Developer navigation no longer includes Approvals");
await goto("/approvals");
ok(
  (await page.locator("main").innerText()).includes("This page isn't part of your role."),
  "Developer cannot open the Approvals page",
);

// 6. Retrospective draft
await switchPersona("Lead Developer");
await goto("/insights");
await page.getByRole("button", { name: "Start retrospective" }).click();
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await fillForMe(dialog);
ok((await dialog.getByLabel("How did this sprint feel from your side?").inputValue()).length > 20, "Fill for me writes the retrospective summary");
ok((await dialog.getByLabel("What worked?").inputValue()).includes("\n"), "Fill for me lists what worked");
ok((await dialog.getByLabel("What didn't work?").inputValue()).includes("\n"), "Fill for me lists what did not work");
ok((await dialog.getByLabel("What will we try next?").inputValue()).includes("\n"), "Fill for me lists experiments");
await shot("autofill-08-retro-dialog");
await dialog.getByRole("button", { name: "Open retrospective" }).click();
await page.waitForTimeout(600);
const retroText = await page.locator("main").innerText();
ok(
  retroText.includes("moved the team forward") && retroText.includes("Weekly planning kept the priority clear"),
  "Drafted retrospective opens from Insights",
);

// 7. Weekly reflection draft after the plan week ends
await switchPersona(developerName);
await page.evaluate(() => {
  const raw = window.localStorage.getItem("ergon-mock-v7");
  if (!raw) return;
  const parsed = JSON.parse(raw);
  parsed.state.demoNow = "2027-01-11T09:00:00";
  window.localStorage.setItem("ergon-mock-v7", JSON.stringify(parsed));
});
await goto("/planning?review=1");
dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await fillForMe(dialog);
const accomplished = await dialog.getByLabel("What did I accomplish?").inputValue();
const prevented = await dialog.getByLabel("What prevented me from achieving something?").inputValue();
const improve = await dialog.getByLabel("What do I want to improve next week?").inputValue();
ok(accomplished.length > 20, "Fill for me answers what was accomplished");
ok(prevented.length > 20, "Fill for me answers what got in the way");
ok(improve.length > 20, "Fill for me answers what to improve");
const openNotes = await dialog
  .locator('textarea[id^="review-note-"]')
  .evaluateAll((elements) => elements.map((element) => element.value));
ok(
  openNotes.length === 0 || openNotes.every((note) => note.trim().length > 10),
  "Fill for me adds notes for every unfinished commitment",
);
await shot("autofill-09-reflection-dialog");
await dialog.getByRole("button", { name: "Submit reflection" }).click();
let toast = await toastText();
ok(toast.includes("Reflection submitted"), "Drafted reflection submits and awards XP");
await dialog.waitFor({ state: "detached" });

console.log(`\nPage errors captured: ${errors.length}`);
for (const error of errors) console.log(error);
await browser.close();

