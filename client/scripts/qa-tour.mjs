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

async function settle() {
  await page.waitForSelector("main#main-content", { timeout: 15000 });
  await page.waitForTimeout(450);
}

async function shot(name, fullPage = true) {
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage });
  console.log(`saved ${name}.png`);
}

async function goto(route) {
  await page.goto(`${base}${route}`, { waitUntil: "domcontentloaded" });
  await settle();
}

const routes = [
  ["empty-tour-01-overview", "/"],
  ["empty-tour-02-workspace", "/workspace"],
  ["empty-tour-03-board", "/board"],
  ["empty-tour-04-timeline", "/timeline"],
  ["empty-tour-05-insights", "/insights"],
  ["empty-tour-06-achievements", "/achievements"],
  ["empty-tour-07-settings-profile", "/settings"],
  ["empty-tour-08-settings-notifications", "/settings?tab=notifications"],
  ["empty-tour-09-settings-team", "/settings?tab=team"],
  ["empty-tour-10-settings-sprints", "/settings?tab=sprints"],
  ["empty-tour-11-settings-gamification", "/settings?tab=gamification"],
  ["empty-tour-12-settings-roles", "/settings?tab=roles"],
];

for (const [name, route] of routes) {
  await goto(route);
  await shot(name);
}

await page.setViewportSize({ width: 390, height: 844 });
await goto("/");
await shot("empty-tour-13-mobile-overview-fold", false);
await page.getByRole("button", { name: "Open navigation" }).click();
await page.waitForTimeout(350);
await shot("empty-tour-14-mobile-nav-open", false);

console.log(`\nErrors captured: ${errors.length}`);
for (const error of errors) console.log(error);
await browser.close();
