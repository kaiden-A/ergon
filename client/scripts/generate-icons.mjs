import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { launchOptions } from "./lib/browser.mjs";

/**
 * Renders the ERGON icon set from the same vector mark as app/icon.svg.
 * Run from client/: `node scripts/generate-icons.mjs`
 */
const root = process.cwd();
const iconsDir = path.join(root, "public", "icons");
fs.mkdirSync(iconsDir, { recursive: true });

function iconSvg({ size, rounded, centeredGlyph }) {
  const glyphTransform = centeredGlyph
    ? "translate(16 16) scale(0.92) translate(-16 -16) translate(-1.575 0)"
    : "";
  const background = rounded
    ? '<rect width="32" height="32" rx="9" fill="url(#g)"/>'
    : '<rect width="32" height="32" fill="url(#g)"/>';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}">
  <defs>
    <linearGradient id="g" x1="4" y1="3" x2="28" y2="29" gradientUnits="userSpaceOnUse">
      <stop stop-color="#C5F4D5"/>
      <stop offset="1" stop-color="#8DE2B0"/>
    </linearGradient>
  </defs>
  ${background}
  <g${glyphTransform ? ` transform="${glyphTransform}"` : ""}>
    <path d="M8.5 9.5h11.2M8.5 16h8.8M8.5 22.5h11.2" fill="none" stroke="#07130D" stroke-width="2.3" stroke-linecap="round"/>
    <circle cx="22.5" cy="16" r="2" fill="#07130D"/>
    <path d="M24.8 13.7 27 11.5M24.8 18.3 27 20.5" fill="none" stroke="#07130D" stroke-width="1.6" stroke-linecap="round" opacity=".7"/>
  </g>
</svg>`;
}

const targets = [
  { file: path.join(iconsDir, "icon-192.png"), size: 192, rounded: true, centeredGlyph: false, transparent: true },
  { file: path.join(iconsDir, "icon-512.png"), size: 512, rounded: true, centeredGlyph: false, transparent: true },
  { file: path.join(iconsDir, "icon-maskable-192.png"), size: 192, rounded: false, centeredGlyph: true, transparent: false },
  { file: path.join(iconsDir, "icon-maskable-512.png"), size: 512, rounded: false, centeredGlyph: true, transparent: false },
  { file: path.join(root, "app", "apple-icon.png"), size: 180, rounded: false, centeredGlyph: true, transparent: false },
];

const browser = await chromium.launch(launchOptions());
try {
  const page = await browser.newPage({ deviceScaleFactor: 1 });
  for (const target of targets) {
    await page.setViewportSize({ width: target.size, height: target.size });
    const svg = iconSvg(target);
    await page.setContent(
      `<!doctype html><html><body style="margin:0;background:transparent">${svg}</body></html>`,
    );
    await page.screenshot({
      path: target.file,
      omitBackground: target.transparent,
      clip: { x: 0, y: 0, width: target.size, height: target.size },
    });
    console.log(`wrote ${path.relative(root, target.file)} (${target.size}x${target.size})`);
  }
} finally {
  await browser.close();
}
