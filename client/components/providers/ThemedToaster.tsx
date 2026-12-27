"use client";

import { Toaster } from "sonner";
import { useTheme } from "@/lib/theme";

export function ThemedToaster() {
  const { theme } = useTheme();
  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      offset={20}
      toastOptions={{
        style: {
          background: "var(--theme-raised)",
          border: "1px solid var(--theme-line-strong)",
          color: "var(--theme-ink)",
          borderRadius: "14px",
          fontSize: "13px",
          boxShadow: "var(--shadow-pop)",
        },
      }}
    />
  );
}
