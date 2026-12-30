"use client";

import { GlassPane, type GlassPaneProps } from "@/components/neoteric/glass-pane";
import { cn } from "@/lib/utils";

/** A top-level ERGON surface. Inner cards stay flat so glass never stacks on glass. */
export function GlassPanel({ className, radius = 24, ...props }: GlassPaneProps) {
  return <GlassPane radius={radius} className={cn("ergon-panel", className)} {...props} />;
}
