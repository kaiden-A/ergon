import { chromium } from "playwright";
import { launchOptions } from "../scripts/lib/browser.mjs";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const browser = await chromium.launch(launchOptions());
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on("console", (m) => { if (m.type() === "error") console.log(`[console:error]`, m.text()); });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
page.on("response", (r) => { if (r.status() >= 400) console.log("[response]", r.status(), r.url()); });
page.on("requestfailed", (r) => console.log("[requestfailed]", r.url(), r.failure()?.errorText));

await page.goto(`${base}/`, { waitUntil: "domcontentloaded" });
await page.waitForSelector("main#main-content", { timeout: 30000 });
const info = await page.evaluate(async () => {
  const reg = await navigator.serviceWorker.ready;
  const worker = reg.active ?? navigator.serviceWorker.controller;
  const reply = await new Promise((resolve) => {
    const ch = new MessageChannel();
    const t = setTimeout(() => resolve(null), 20000);
    ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data); };
    worker.postMessage({ type: "ERGON_PWA_PING" }, [ch.port2]);
  });
  const keys = await caches.keys();
  const shellKey = keys.find((k) => k.startsWith("ergon-shell-"));
  const cache = await caches.open(shellKey);
  const board = await cache.match(new URL("/board", location.origin).href);
  const html = board ? await board.text() : "";
  const scripts = [...html.matchAll(/<script src="([^"]+)/g)].map((m) => m[1]);
  const missing = [];
  for (const s of scripts) {
    if (!(await cache.match(new URL(s, location.origin).href))) missing.push(s);
  }
  const live = await (await fetch("/board")).text();
  const liveScripts = [...live.matchAll(/<script src="([^"]+)/g)].map((m) => m[1]);
  const allKeys = (await cache.keys()).map((r) => new URL(r.url).pathname);
  return {
    reply,
    cachedCount: scripts.length,
    missing,
    liveCount: liveScripts.length,
    liveNotCached: liveScripts.filter((s) => !allKeys.includes(new URL(s, location.origin).pathname)),
    cachedBoardChunks: scripts.filter((s) => !!s && /chunks\/_(?!next|turbopack)/.test(s)),
    liveBoardChunks: liveScripts.filter((s) => !!s && /chunks\/_(?!next|turbopack)/.test(s)),
  };
});
console.log(JSON.stringify(info, null, 1));

await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector("main#main-content");
await context.setOffline(true);
console.log("--- offline goto /board ---");
try {
  const res = await page.goto(`${base}/board`, { waitUntil: "domcontentloaded", timeout: 30000 });
  console.log("goto status:", res?.status(), res?.fromServiceWorker());
  await page.waitForTimeout(2000);
  console.log("has main:", (await page.content()).includes("main-content"));
  console.log("body:", (await page.locator("body").innerText()).slice(0, 240).replace(/\n+/g, " | "));
} catch (e) {
  console.log("goto error:", e.message);
}
await context.setOffline(false);
await browser.close();
