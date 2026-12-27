import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { launchOptions } from "./lib/browser.mjs";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const outDir = path.resolve("qa/screens");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
// Simulate a browser carrying old seeded demo data and an old theme preference.
await context.addInitScript(() => {
  try {
    window.localStorage.setItem(
      "ergon-mock-v2",
      JSON.stringify({ state: { currentUserId: "usr_aisyah", demoNow: "2099-01-01T00:00:00" }, version: 1 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v3",
      JSON.stringify({ state: { team: { id: "team_old", name: "Old Team" } }, version: 2 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v4",
      JSON.stringify({ state: { team: { id: "team_old", name: "Old Team" } }, version: 1 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v5",
      JSON.stringify({ state: { teams: [{ id: "team_old", name: "Old Team" }] }, version: 1 }),
    );
    window.localStorage.setItem(
      "ergon-mock-v6",
      JSON.stringify({ state: { teams: [{ id: "team_old", name: "Old Team" }] }, version: 1 }),
    );
    window.localStorage.setItem("ergon-mock-v1", "legacy");
    window.localStorage.setItem("ergon-theme", "light");
  } catch {
    // Ignore storage failures in the init script.
  }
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
  await page.waitForTimeout(450);
}

async function goto(route) {
  await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
  await settle();
}

async function shot(name, fullPage = true) {
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage });
  console.log(`saved ${name}.png`);
}

async function currentTheme() {
  return page.evaluate(() => document.documentElement.dataset.theme ?? null);
}

await goto("/");
ok((await currentTheme()) === "dark", "First visit defaults to Night Shift (dark), ignoring the old theme");

const legacyAfterLoad = await page.evaluate(() => ({
  v1: window.localStorage.getItem("ergon-mock-v1"),
  v2: window.localStorage.getItem("ergon-mock-v2"),
  v3: window.localStorage.getItem("ergon-mock-v3"),
  v4: window.localStorage.getItem("ergon-mock-v4"),
  v5: window.localStorage.getItem("ergon-mock-v5"),
  v6: window.localStorage.getItem("ergon-mock-v6"),
  theme: window.localStorage.getItem("ergon-theme"),
}));
ok(
  legacyAfterLoad.v1 === null &&
    legacyAfterLoad.v2 === null &&
    legacyAfterLoad.v3 === null &&
    legacyAfterLoad.v4 === null &&
    legacyAfterLoad.v5 === null &&
    legacyAfterLoad.v6 === null &&
    legacyAfterLoad.theme === null,
  "Legacy workspace data and theme keys are cleaned up on load",
);

let main = await page.locator("main").innerText();
ok(
  main.includes("Delivery overview") &&
    main.includes("Your workspace is empty") &&
    main.includes("Create your team"),
  "Legacy edits are ignored; the workspace opens empty with team creation first",
);

await page.getByRole("button", { name: "Switch to light mode" }).click();
await page.waitForTimeout(400);
ok((await currentTheme()) === "light", "Theme button switches the document to light mode");
ok(
  (await page.evaluate(() => window.localStorage.getItem("ergon-theme-v2"))) === "light",
  "Theme choice is stored under the current key",
);

await shot("light-empty-overview");
for (const [name, route] of [
  ["light-empty-workspace", "/workspace"],
  ["light-empty-board", "/board"],
  ["light-empty-timeline", "/timeline"],
  ["light-empty-insights", "/insights"],
  ["light-empty-achievements", "/achievements"],
  ["light-empty-settings-team", "/settings?tab=team"],
  ["light-empty-settings-roles", "/settings?tab=roles"],
]) {
  await goto(route);
  await shot(name);
}

await page.reload({ waitUntil: "domcontentloaded" });
await settle();
ok((await currentTheme()) === "light", "Light mode persists across a reload");

await page.setViewportSize({ width: 390, height: 844 });
await goto("/");
await shot("light-empty-mobile-overview-fold", false);

await page.getByRole("button", { name: "Switch to dark mode" }).click();
await page.waitForTimeout(350);
ok((await currentTheme()) === "dark", "Theme button switches back to dark mode");

console.log(`\nErrors captured: ${errors.length}`);
for (const error of errors) console.log(error);
await browser.close();

