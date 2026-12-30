"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { Paint } from "@/components/neoteric/engine/renderer";
import type { Look } from "@/components/neoteric/engine/look";
import { GlassScene } from "@/components/neoteric/glass-scene";
import { useTheme } from "@/lib/theme";

const ScenePortalContext = createContext<HTMLElement | null>(null);

/** Keeps dialogs, drawers and menus inside the glass scene so panes and toasts share one stacking context. */
export function useGlassPortalContainer() {
  return useContext(ScenePortalContext);
}

type Palette = {
  base: [string, string, string];
  glowMint: string;
  glowTeal: string;
  glowWarm: string;
  streak: string;
  line: string;
  lineStrong: string;
  ridge: string;
  ridgeAlt: string;
  summit: string;
};

const DARK: Palette = {
  base: ["#060e0d", "#081614", "#0e1916"],
  glowMint: "rgba(92, 216, 166, 0.24)",
  glowTeal: "rgba(48, 126, 144, 0.24)",
  glowWarm: "rgba(228, 150, 84, 0.17)",
  streak: "rgba(208, 255, 236, 0.065)",
  line: "214, 248, 232",
  lineStrong: "164, 242, 208",
  ridge: "rgba(80, 196, 146, 0.06)",
  ridgeAlt: "rgba(26, 96, 96, 0.09)",
  summit: "rgba(163, 242, 204, 0.13)",
};

const LIGHT: Palette = {
  base: ["#f2efe4", "#e9eee4", "#e1ebe3"],
  glowMint: "rgba(74, 170, 132, 0.28)",
  glowTeal: "rgba(83, 150, 152, 0.2)",
  glowWarm: "rgba(236, 175, 112, 0.34)",
  streak: "rgba(255, 255, 255, 0.5)",
  line: "34, 72, 57",
  lineStrong: "20, 98, 72",
  ridge: "rgba(26, 114, 84, 0.075)",
  ridgeAlt: "rgba(201, 157, 104, 0.12)",
  summit: "rgba(20, 104, 77, 0.17)",
};

const DARK_LOOK: Look = {
  frost: 42,
  tint: 44,
  refraction: 84,
  saturation: 74,
};

const LIGHT_LOOK: Look = {
  frost: 28,
  tint: 42,
  refraction: 78,
  saturation: 78,
};

function fillGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color);
  glow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function contourY(u: number, base: number, width: number, lift: number, phase: number) {
  return (
    base +
    (u - 0.5) * width * -0.15 +
    lift * Math.sin(u * 5.2 + phase) +
    lift * 0.42 * Math.sin(u * 9.8 - phase * 0.45 + 1.3) +
    lift * 0.16 * Math.sin(u * 19.5 + 0.6)
  );
}

function drawContours(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Palette,
  dark: boolean,
) {
  const spacing = Math.max(64, Math.min(84, width * 0.055));
  const lift = Math.max(38, Math.min(62, width * 0.036));
  const rows = Math.ceil(height / spacing) + 8;

  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (let row = -4; row < rows; row += 1) {
    const base = row * spacing + (dark ? 26 : 34);
    const index = Math.abs(row) % 5 === 0;
    const phase = 0.55 + row * 0.16;
    ctx.beginPath();
    for (let x = -32; x <= width + 32; x += 24) {
      const u = x / Math.max(width, 1);
      const y = contourY(u, base, width, lift, phase);
      if (x === -32) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = `rgba(${index ? palette.lineStrong : palette.line}, ${
      index ? (dark ? 0.2 : 0.19) : dark ? 0.085 : 0.095
    })`;
    ctx.lineWidth = index ? 1.25 : 1;
    ctx.stroke();
  }

  // Two broad ribbons of higher ground give the field weight behind the glass.
  for (let ribbon = 0; ribbon < 2; ribbon += 1) {
    const base = ribbon === 0 ? height * 0.18 : height * 0.68;
    const phase = ribbon === 0 ? 1.4 : 3.7;
    ctx.beginPath();
    ctx.moveTo(-32, height + 40);
    for (let x = -32; x <= width + 32; x += 28) {
      const u = x / Math.max(width, 1);
      ctx.lineTo(x, contourY(u, base, width, lift, phase) - 34);
    }
    ctx.lineTo(width + 32, height + 40);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, base - 220, 0, base + 260);
    fill.addColorStop(0, "rgba(0, 0, 0, 0)");
    fill.addColorStop(0.38, ribbon === 0 ? palette.ridge : palette.ridgeAlt);
    fill.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function drawSummit(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotation: number,
  palette: Palette,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.lineJoin = "round";
  for (let ring = 1; ring <= 10; ring += 1) {
    const scale = ring / 10;
    ctx.beginPath();
    for (let angle = 0; angle <= Math.PI * 2 + 0.05; angle += Math.PI / 36) {
      const wobble = 1 + 0.055 * Math.sin(angle * 3 + ring * 0.42) + 0.03 * Math.sin(angle * 5 - ring * 0.3);
      const x = Math.cos(angle) * rx * scale * wobble;
      const y = Math.sin(angle) * ry * scale * wobble;
      if (angle === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = palette.summit;
    ctx.lineWidth = ring % 3 === 0 ? 1.2 : 0.9;
    ctx.stroke();
  }
  ctx.restore();
}

function paintScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  palette: Palette,
  dark: boolean,
) {
  const base = ctx.createLinearGradient(0, 0, width * 0.7, height);
  base.addColorStop(0, palette.base[0]);
  base.addColorStop(0.52, palette.base[1]);
  base.addColorStop(1, palette.base[2]);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  ctx.save();
  ctx.globalCompositeOperation = dark ? "screen" : "source-over";
  fillGlow(ctx, width * 0.16, Math.min(240, height * 0.12), Math.max(620, width * 0.66), palette.glowMint);
  fillGlow(ctx, width * 0.92, Math.min(340, height * 0.2), Math.max(520, width * 0.56), palette.glowTeal);
  fillGlow(ctx, width * 0.86, height * 0.86, Math.max(600, width * 0.64), palette.glowWarm);
  fillGlow(ctx, width * 0.05, height * 0.97, Math.max(540, width * 0.5), dark ? palette.glowTeal : palette.glowMint);
  ctx.restore();

  // A diagonal shaft of light, like sun across a contour map.
  ctx.save();
  ctx.translate(width * 0.62, height * 0.25);
  ctx.rotate(-0.62);
  const shaft = ctx.createLinearGradient(0, -width * 0.9, 0, width * 0.9);
  shaft.addColorStop(0, "rgba(0, 0, 0, 0)");
  shaft.addColorStop(0.46, palette.streak);
  shaft.addColorStop(0.54, palette.streak);
  shaft.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = shaft;
  ctx.fillRect(-width, -width * 0.9, width * 2, width * 1.8);
  ctx.restore();

  drawContours(ctx, width, height, palette, dark);

  drawSummit(ctx, width * 0.86, Math.min(118, height * 0.1), Math.max(150, width * 0.17), Math.max(104, width * 0.115), -0.28, palette);
  if (height > 1100) {
    drawSummit(ctx, width * 0.12, height - 230, Math.max(170, width * 0.2), Math.max(110, width * 0.125), 0.36, palette);
  }
  if (height > 2400) {
    drawSummit(ctx, width * 0.88, height * 0.56, Math.max(140, width * 0.16), Math.max(96, width * 0.1), -0.4, palette);
  }
}

const paintDark: Paint = (ctx, width, height) => paintScene(ctx, width, height, DARK, true);
const paintLight: Paint = (ctx, width, height) => paintScene(ctx, width, height, LIGHT, false);

export function ErgonGlassScene({ children }: { children: ReactNode }) {
  const { theme } = useTheme();
  const [sceneElement, setSceneElement] = useState<HTMLDivElement | null>(null);
  const paint = useCallback<Paint>(
    (ctx, width, height) => {
      if (theme === "light") paintLight(ctx, width, height);
      else paintDark(ctx, width, height);
    },
    [theme],
  );

  return (
    <ScenePortalContext value={sceneElement}>
      <GlassScene
        ref={setSceneElement}
        paint={paint}
        appearance={theme}
        look={theme === "light" ? LIGHT_LOOK : DARK_LOOK}
        corners={0.88}
        className="ergon-scene"
        style={{ minHeight: "100vh" }}
      >
        {children}
      </GlassScene>
    </ScenePortalContext>
  );
}
