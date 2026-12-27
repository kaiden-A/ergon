import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { launchOptions } from "./lib/browser.mjs";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const outDir = path.resolve("qa/screens");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addInitScript(() => {
  try {
    window.localStorage.setItem(
      "ergon-mock-v2",
      JSON.stringify({ state: { currentUserId: "usr_aisyah" }, version: 1 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v3",
      JSON.stringify({ state: { team: { id: "team_old", name: "Old Team" } }, version: 2 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v4",
      JSON.stringify({ state: { team: { id: "team_old_2", name: "Old Team 2" } }, version: 1 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v5",
      JSON.stringify({ state: { teams: [{ id: "team_old_3", name: "Old Team 3" }] }, version: 1 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v6",
      JSON.stringify({ state: { teams: [{ id: "team_old_4", name: "Old Team 4" }] }, version: 1 }),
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
  await page.waitForTimeout(250);
}

// 1. Empty workspace on first load
await goto("/");
let main = await page.locator("main").innerText();
ok(
  main.includes("Your workspace is empty") &&
    main.includes("Delivery overview") &&
    main.includes("Create your team"),
  "Fresh app opens with no team and a create-team first step",
);
ok((await page.getByRole("button", { name: "Switch persona" }).innerText()).includes("Lead Developer"), "Lead Developer is the only bootstrap persona");
const legacy = await page.evaluate(() => ({
  v2: window.localStorage.getItem("ergon-mock-v2"),
  v3: window.localStorage.getItem("ergon-mock-v3"),
  v4: window.localStorage.getItem("ergon-mock-v4"),
  v5: window.localStorage.getItem("ergon-mock-v5"),
  v6: window.localStorage.getItem("ergon-mock-v6"),
}));
ok(
  legacy.v2 === null &&
    legacy.v3 === null &&
    legacy.v4 === null &&
    legacy.v5 === null &&
    legacy.v6 === null,
  "Earlier workspace keys are removed so onboarding starts clean",
);
const leadNav = (await page.locator('nav[aria-label="Primary navigation"] a').allInnerTexts()).join(" ");
ok(
  ["Workspace", "Board", "Timeline", "Approvals", "Insights"].every((label) =>
    leadNav.includes(label),
  ),
  "Lead developer navigation combines developer work with timeline, setup and insights",
);
await shot("empty-01-lead-overview");

// 2. Lead developer creates the team before anyone can be invited
await goto("/settings?tab=team");
main = await page.locator("main").innerText();
ok(main.includes("Create your team.") && !main.includes("Invite member"), "Team creation comes before invitations");
ok(!main.includes("Ziqry") && !main.includes("Aisyah"), "No teammates exist before the team is created");
await shot("empty-02-create-team");
await page.getByLabel("Team name").fill("IIUMSU Digital Team");
await page.getByLabel("Description").fill("Build reliable tools for members, one reviewed sprint at a time.");
await page.getByRole("button", { name: "Create team" }).click();
await page.waitForTimeout(700);
main = await page.locator("main").innerText();
ok(main.includes("Invite member") && main.includes("IIUMSU Digital Team"), "Creating the team unlocks invitations");
await invite({ name: "Ziqry Hakim", email: "ziqry@example.com", title: "Team Advisor", role: "supervisor" });
await invite({ name: "Aisyah Rahman", email: "aisyah@example.com", title: "Frontend Developer", role: "developer" });
main = await page.locator("main").innerText();
ok(main.includes("Ziqry Hakim") && main.includes("Aisyah Rahman"), "Lead developer can invite a supervisor and a developer");

// 3. Lead developer overview updates its checklist
await goto("/");
main = await page.locator("main").innerText();
ok(
  main.includes("Your workspace is empty") &&
    main.includes("Invite your people") &&
    !main.includes("Invite a developer first"),
  "Setup checklist advances from team creation to invitations and the first sprint",
);
await shot("empty-03-lead-ready");

// 4. Lead developer creates the first sprint (also checks the compact dialog layout)
await page.getByRole("link", { name: "Create first sprint" }).click();
await page.setViewportSize({ width: 1280, height: 620 });
let dialog = page.getByRole("dialog");
await dialog.waitFor({ state: "visible" });
await page.waitForTimeout(250);
const compactDialog = await dialog.boundingBox();
const compactContinue = await dialog.getByRole("button", { name: "Continue" }).boundingBox();
const compactScroll = await dialog.locator(".overflow-y-auto").first().evaluate((element) => ({
  clientHeight: element.clientHeight,
  scrollHeight: element.scrollHeight,
}));
ok(Boolean(compactDialog && compactContinue), "Sprint dialog renders in a 620px-tall viewport");
ok(
  compactDialog.y >= 0 && compactDialog.y + compactDialog.height <= 620.5,
  "Sprint dialog stays fully inside the viewport",
);
ok(
  compactContinue.y + compactContinue.height <= compactDialog.y + compactDialog.height,
  "Sprint dialog footer is pinned inside the dialog",
);
ok(
  compactScroll.scrollHeight > compactScroll.clientHeight,
  "Sprint dialog body scrolls without moving the footer",
);
await dialog.getByLabel("Sprint name").fill("Sprint 01 — First Release");
await dialog.getByLabel("Description").fill("Ship the first working feature as a team.");
await dialog.getByRole("textbox", { name: "Objective 1", exact: true }).fill("The first feature is live on staging");
await dialog.getByRole("button", { name: "Continue" }).click();
await page.waitForTimeout(250);
ok(
  (await dialog.locator(".overflow-y-auto").first().evaluate((element) => element.scrollTop)) === 0,
  "Sprint dialog returns to the top on the next step",
);
ok((await dialog.innerText()).includes("Assign a domain of accountability"), "Sprint wizard moves to responsibilities");
const responsibilityFields = dialog.getByLabel("Responsibility");
const responsibilityCount = await responsibilityFields.count();
ok(responsibilityCount === 2, "Sprint wizard includes the lead developer alongside the developer");
for (let index = 0; index < responsibilityCount; index += 1) {
  await responsibilityFields
    .nth(index)
    .fill(index === 0 ? "Feature delivery" : "Frontend development");
  await dialog
    .getByLabel("Summary")
    .nth(index)
    .fill(
      index === 0
        ? "Keep delivery moving and ship a first slice."
        : "Own the first feature from UI to staging.",
    );
  await dialog
    .getByLabel("What good looks like")
    .nth(index)
    .fill(index === 0 ? "A clear board and a reviewed release." : "A reviewed, working feature.");
}
await dialog.getByRole("button", { name: "Continue" }).click();
ok((await dialog.innerText()).includes("Sprint 01 — First Release"), "Review step summarises the first sprint");
await page.screenshot({ path: path.join(outDir, "empty-04-sprint-wizard-compact.png") });
console.log("saved empty-04-sprint-wizard-compact.png");
await dialog.getByRole("button", { name: "Create sprint" }).click();
await page.waitForTimeout(800);
await page.setViewportSize({ width: 1440, height: 1000 });
main = await page.locator("main").innerText();
const sprintOptions = await page.locator("#filter-sprint option").allInnerTexts();
ok(sprintOptions.some((label) => label.includes("S01") && label.includes("active")), "First sprint is created as S01 and active");
ok(/open space/i.test(main), "First board opens with empty lanes");
await shot("empty-05-first-board-empty");

// 5. Lead developer adds the first task
await page.getByRole("button", { name: "Add task" }).first().click();
dialog = page.getByRole("dialog");
await dialog.getByLabel("Title").fill("Build the first feature");
await dialog.locator("#new-task-assignee").selectOption({ label: "Aisyah Rahman · Frontend Developer" });
await dialog.getByLabel("Priority").selectOption("high");
await dialog.getByRole("button", { name: "Add task" }).click();
await page.waitForTimeout(500);
dialog = page.getByRole("dialog");
ok((await dialog.innerText()).includes("Build the first feature"), "First task opens in the task sheet");
ok((await dialog.innerText()).includes("ERG-101"), "First task gets key ERG-101");
await dialog.getByRole("button", { name: "Close", exact: true }).last().click();
await dialog.waitFor({ state: "detached" });
main = await page.locator("main").innerText();
ok(main.includes("Build the first feature"), "First task appears on the board");
await shot("empty-06-first-task");

// 6. Developer creates and submits the first weekly plan
await switchPersona("Aisyah Rahman");
await goto("/planning");
main = await page.locator("main").innerText();
ok(main.includes("Not started") || main.includes("Start with one outcome"), "First weekly plan starts empty");
await page.getByRole("button", { name: "Add commitment" }).first().click();
dialog = page.getByRole("dialog");
await dialog.getByLabel("Commitment").fill("Build the first feature end to end");
await dialog.getByLabel("Expected outcome").fill("The feature works on staging and is ready for review.");
await dialog.getByLabel("Responsibility").selectOption({ label: "Frontend development" });
await dialog.getByRole("button", { name: "Add commitment" }).click();
await dialog.waitFor({ state: "detached" });
await page.waitForTimeout(400);
main = await page.locator("main").innerText();
ok(main.includes("1 commitment ready for review."), "First commitment appears in the week plan");
await page.getByRole("button", { name: "Submit for review" }).first().click();
let toast = await toastText();
ok(toast.includes("+40 XP"), "Submitting the first plan awards XP");
ok((await page.locator("main").innerText()).includes("With Ziqry for review"), "First plan moves to review");
await shot("empty-07-first-plan");

// 7. Supervisor reviews and approves the first plan
await switchPersona("Ziqry Hakim");
await goto("/approvals");
main = await page.locator("main").innerText();
ok(main.includes("1 plan awaiting review"), "Supervisor sees the first submitted plan in the queue");
await page.getByRole("button", { name: /Aisyah Rahman/ }).first().click();
const panel = page.locator("section[aria-label*='Aisyah Rahman']");
await panel.waitFor({ state: "visible" });
await panel.getByLabel("Feedback for Aisyah Rahman").fill("Clear first plan. Go ahead.");
await panel.getByRole("button", { name: "Approve plan" }).click();
toast = await toastText();
ok(toast.includes("notified"), "Supervisor approves the first plan");
await shot("empty-08-first-review");

// 8. Team insights now has real data
await goto("/insights");
main = await page.locator("main").innerText();
ok(main.includes("Aisyah Rahman") && main.includes("Planning this week"), "Insights reflect the first sprint data");

// 9. Supervisor can oversee but not set up or edit delivery
await goto("/board");
ok((await page.getByRole("button", { name: "New sprint" }).count()) === 0, "Supervisor has no New sprint action");
ok((await page.getByRole("button", { name: "Add task" }).count()) === 0, "Supervisor has no Add task action");
await goto("/settings?tab=team");
main = await page.locator("main").innerText();
ok(main.includes("That setting belongs to a lead developer."), "Supervisor cannot manage team settings");

// 10. Lead developer also works as a developer, but never approves plans
await switchPersona("Lead Developer");
await goto("/settings?tab=team");
ok((await page.locator("main").innerText()).includes("Invite member"), "Lead developer still owns team setup");
await goto("/");
main = await page.locator("main").innerText();
ok(main.includes("With your supervisor") && main.includes("Queue clear"), "Approved work leaves the supervisor queue and returns to the lead overview");
const leadReviewButtonCount = await page.getByRole("button", { name: /Approve plan|Approve|Request changes/ }).count();
ok(leadReviewButtonCount === 0, "Lead developer overview has no approval controls");
await shot("empty-09-lead-delivery");
await goto("/approvals");
main = await page.locator("main").innerText();
ok(
  !main.includes("This page isn't part of your role.") &&
    main.includes("Approvals") &&
    main.includes("Approval requests"),
  "Lead developer can open Approvals for their own plans and requests",
);
const approvalsReviewButtons = await page.getByRole("button", { name: /Approve plan|Request changes/ }).count();
ok(approvalsReviewButtons === 0, "Lead developer gets no plan review controls");
await shot("empty-10-lead-approvals");
await goto("/planning");
main = await page.locator("main").innerText();
ok(
  !main.includes("This page isn't part of your role.") &&
    main.includes("A few clear outcomes for the week."),
  "Lead developer can open Planning and own a weekly plan",
);
await goto("/my-tasks");
main = await page.locator("main").innerText();
ok(
  !main.includes("This page isn't part of your role.") && main.includes("My tasks"),
  "Lead developer can open My tasks for their own work",
);

// 11. Reset workspace clears everything again
await page.getByRole("button", { name: "Switch persona" }).click();
await page.getByRole("menuitem", { name: "Reset workspace" }).click();
await page.waitForTimeout(700);
main = await page.locator("main").innerText();
ok(main.includes("Your workspace is empty"), "Reset workspace returns to an empty workspace");
const afterReset = await page.evaluate(() => {
  const raw = window.localStorage.getItem("ergon-mock-v7");
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  return {
    users: parsed.state?.users?.map((user) => `${user.name}:${user.role}`) ?? null,
    teams: parsed.state?.teams?.length ?? -1,
    activeTeamId:
      parsed.state && "activeTeamId" in parsed.state ? parsed.state.activeTeamId : "missing",
    teamMembers: parsed.state?.teamMembers?.length ?? -1,
  };
});
ok(
  afterReset === null ||
    (afterReset.users?.length === 1 &&
      afterReset.users[0] === "Lead Developer:lead" &&
      afterReset.teams === 0 &&
      afterReset.activeTeamId === null &&
      afterReset.teamMembers === 0),
  "Reset removes every team, invited member, and all created work",
);

console.log(`\nPage errors captured: ${errors.length}`);
for (const error of errors) console.log(error);
await browser.close();

