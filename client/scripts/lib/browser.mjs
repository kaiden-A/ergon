import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Prefer an explicit CHROMIUM_PATH, then a locally cached Playwright Chromium.
 * Leaving this undefined lets Playwright resolve its own bundled browser.
 */
export function findChromium() {
  if (process.env.CHROMIUM_PATH) return process.env.CHROMIUM_PATH;
  const cacheRoot = path.join(
    process.env.LOCALAPPDATA ?? path.join(os.homedir(), ".cache"),
    "ms-playwright",
  );
  if (!fs.existsSync(cacheRoot)) return undefined;
  const candidates = fs
    .readdirSync(cacheRoot)
    .filter((entry) => /^chromium-\d+$/.test(entry))
    .sort()
    .reverse();
  for (const entry of candidates) {
    const candidate = path.join(cacheRoot, entry, "chrome-win64", "chrome.exe");
    if (fs.existsSync(candidate)) return candidate;
  }
  return undefined;
}

export function launchOptions() {
  const executablePath = findChromium();
  return executablePath ? { headless: true, executablePath } : { headless: true };
}
