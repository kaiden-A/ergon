"use client";

import { GlassToaster } from "@/components/neoteric/glass-toast";
import { useTheme } from "@/lib/theme";

export function ThemedToaster() {
  const { theme } = useTheme();
  return <GlassToaster appearance={theme} className="ergon-toaster" />;
}
