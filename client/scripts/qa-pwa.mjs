import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { launchOptions } from "./lib/browser.mjs";

/**
 * PWA QA: manifest + icons + service worker precache + install UI + offline use.
 * Run against a dev or production server: `npm run qa:pwa`
 */
const base = process.env.BASE_URL ?? "http://localhost:3000";
const outDir = path.resolve("qa/screens");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();

let offlinePhase = false;
const errors = [];
page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
page.on("console", (message) => {
  if (message.type() !== "error") return;
  const text = message.text();
  if (offlinePhase && /Failed to fetch RSC payload|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(text)) {
    return;
  }
  errors.push(`console: ${text}`);
});

function ok(condition, message) {
  if (!condition) throw new Error(`FAILED: ${message}`);
  console.log(`ok - ${message}`);
}

async function settle() {
  await page.waitForSelector("main#main-content", { timeout: 30000 });
  await page.waitForTimeout(500);
}

await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
await settle();

// ---------------------------------------------------------------------------
// Manifest & metadata
// ---------------------------------------------------------------------------
const manifestHref = await page.locator('link[rel="manifest"]').getAttribute("href");
ok(Boolean(manifestHref), "Document links to a web app manifest");

const manifest = await page.evaluate(async (href) => (await fetch(href)).json(), manifestHref);
ok(
  manifest.display === "standalone" && manifest.start_url === "/" && manifest.scope === "/",
  "Manifest launches standalone from /",
);
ok(
  manifest.name?.includes("ERGON") && manifest.short_name === "ERGON",
  "Manifest carries the ERGON name and short name",
);
ok(
  Boolean(manifest.theme_color) && Boolean(manifest.background_color),
  "Manifest declares theme and background colors",
);
ok(
  manifest.icons?.some((icon) => icon.sizes === "192x192" && String(icon.purpose).includes("any")),
  "Manifest declares a 192px icon",
);
ok(
  manifest.icons?.some((icon) => icon.sizes === "512x512" && String(icon.purpose).includes("any")),
  "Manifest declares a 512px icon",
);
ok(
  manifest.icons?.some((icon) => icon.sizes === "512x512" && String(icon.purpose).includes("maskable")),
  "Manifest declares a 512px maskable icon",
);
ok(
  Array.isArray(manifest.shortcuts) && manifest.shortcuts.length >= 3,
  "Manifest exposes home-screen shortcuts",
);

const iconChecks = await page.evaluate(async (icons) => {
  const results = [];
  for (const icon of icons) {
    const response = await fetch(icon.src);
    results.push({ src: icon.src, ok: response.ok, type: response.headers.get("content-type") });
  }
  return results;
}, manifest.icons);
ok(
  iconChecks.every((icon) => icon.ok && icon.type?.includes("image/png")),
  "Every manifest icon loads as PNG",
);

const appleIconHref = await page.locator('link[rel="apple-touch-icon"]').getAttribute("href");
ok(Boolean(appleIconHref), "Document declares an apple-touch-icon");
const appleIconOk = await page.evaluate(async (href) => (await fetch(href)).ok, appleIconHref);
ok(appleIconOk, "Apple touch icon loads");

const capableMeta = await page.evaluate(() => {
  const meta =
    document.querySelector('meta[name="mobile-web-app-capable"]') ??
    document.querySelector('meta[name="apple-mobile-web-app-capable"]');
  return meta?.getAttribute("content") ?? null;
});
ok(capableMeta === "yes", "Standalone web-app capability meta is present");
const viewportMeta = await page.locator('meta[name="viewport"]').getAttribute("content");
ok(viewportMeta?.includes("viewport-fit=cover"), "Viewport opts into safe-area layout");

// ---------------------------------------------------------------------------
// Service worker registration & precache
// ---------------------------------------------------------------------------
const swInfo = await page.evaluate(async () => {
  const registration = await navigator.serviceWorker.ready;
  const worker = registration.active ?? navigator.serviceWorker.controller;
  const reply = await new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 20000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(event.data);
    };
    worker.postMessage({ type: "ERGON_PWA_PING" }, [channel.port2]);
  });
  const keys = await caches.keys();
  const shellKey = keys.find((key) => key.startsWith("ergon-shell-"));
  const cachedRoutes = [];
  if (shellKey) {
    const cache = await caches.open(shellKey);
    for (const route of [
      "/",
      "/workspace",
      "/my-tasks",
      "/board",
      "/timeline",
      "/planning",
      "/approvals",
      "/insights",
      "/achievements",
      "/settings",
    ]) {
      if (await cache.match(new URL(route, location.origin).href)) cachedRoutes.push(route);
    }
  }
  return {
    scope: registration.scope,
    active: Boolean(registration.active),
    reply,
    shellKey,
    cachedRoutes,
  };
});
ok(swInfo.active && swInfo.scope === `${base}/`, "Service worker is active at the site root");
ok(
  swInfo.reply?.type === "ERGON_PWA_PONG" && swInfo.reply?.offlineReady === true,
  "Service worker reports the app shell is cached",
);
ok(
  swInfo.cachedRoutes.length === 10,
  `All 10 app routes are precached (${swInfo.cachedRoutes.length}/10)`,
);

await page.reload({ waitUntil: "domcontentloaded" });
await settle();
ok(
  await page.evaluate(() => Boolean(navigator.serviceWorker.controller)),
  "Page is controlled by the service worker after reload",
);

// ---------------------------------------------------------------------------
// Install UI
// ---------------------------------------------------------------------------
const swHeaders = await page.evaluate(async () => {
  const response = await fetch("/sw.js");
  return {
    ok: response.ok,
    cacheControl: response.headers.get("cache-control"),
    allowed: response.headers.get("service-worker-allowed"),
  };
});
ok(
  swHeaders.ok &&
    /no-cache|no-store/.test(swHeaders.cacheControl ?? "") &&
    swHeaders.allowed === "/",
  "Service worker is served no-store at scope /",
);

const installButton = page.getByRole("button", { name: "Install app" });
ok(await installButton.isVisible(), "Top bar exposes an Install app button");
await installButton.click();
await page.waitForSelector('[role="dialog"]', { timeout: 5000 });
const dialogText = await page.locator('[role="dialog"]').innerText();
ok(
  /Install|installed/i.test(dialogText) &&
    /(home screen|browser menu|address bar|Share)/i.test(dialogText),
  "Install dialog explains how to add ERGON to the home screen",
);
await page.screenshot({ path: path.join(outDir, "pwa-install-dialog.png") });
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

await page.goto(`${base}/settings?tab=app`, { waitUntil: "domcontentloaded" });
await settle();
const settingsText = await page.locator("main").innerText();
ok(
  settingsText.includes("Install ERGON on this device") &&
    settingsText.includes("App status") &&
    settingsText.includes("Offline use"),
  "Settings has an App & install tab with device status",
);
ok(
  settingsText.includes("Cached") && settingsText.includes("Ready"),
  "Settings reports cached app shell and offline readiness",
);
await page.screenshot({ path: path.join(outDir, "pwa-settings-app.png"), fullPage: true });

// ---------------------------------------------------------------------------
// Offline
// ---------------------------------------------------------------------------
// `next dev` renames chunks between HMR updates, so a shell cached mid-compile
// cannot hydrate reliably offline. Offline checks run against production builds.
const isDevServer = await page.evaluate(() =>
  [...document.scripts].some((script) => /development|hmr-client/.test(script.src)),
);

if (isDevServer) {
  console.log(
    "\nnote - Next dev server detected: skipping offline hydration checks (run `npm run build && npm run start` for the full check)",
  );
} else {
  offlinePhase = true;
  await context.setOffline(true);
  try {
    await page.goto(`${base}/board`, { waitUntil: "domcontentloaded" });
    await settle();
    let mainText = await page.locator("main").innerText();
    ok(
      mainText.length > 0 && /board/i.test(mainText) && !/Opening your workspace/i.test(mainText),
      "Precached route opens offline from a cold navigation",
    );

    await page.locator('a[href="/timeline"]').first().click();
    await page.waitForFunction(() => location.pathname === "/timeline", undefined, {
      timeout: 20000,
    });
    await settle();
    await page.waitForTimeout(900);
    mainText = await page.locator("main").innerText();
    ok(
      /Timeline/i.test(mainText) && mainText.length > 100,
      "In-app navigation still resolves offline through the cached shell",
    );
    await page.screenshot({ path: path.join(outDir, "pwa-offline-timeline.png"), fullPage: true });

    await page.goto(`${base}/settings?tab=app`, { waitUntil: "domcontentloaded" });
    await settle();
    await page.waitForTimeout(700);
    const offlineSettings = await page.locator("main").innerText();
    ok(
      offlineSettings.includes("Install ERGON on this device"),
      "Query-string routes are served offline from the clean shell cache",
    );
  } finally {
    await context.setOffline(false);
    offlinePhase = false;
  }
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------
console.log(`\nErrors captured: ${errors.length}`);
for (const error of errors) console.log(error);
ok(errors.length === 0, "No unexpected page or console errors during the PWA flow");

await browser.close();
