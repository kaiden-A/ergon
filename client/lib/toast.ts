"use client";

import { toast as glassToast } from "@/components/neoteric/glass-toast";

type GlassOptions = NonNullable<Parameters<typeof glassToast>[1]>;
type LegacyOptions = {
  description?: string;
  duration?: number;
  action?: { label: string; onClick: () => void };
};

function adapt(options?: LegacyOptions): GlassOptions | undefined {
  if (!options) return undefined;
  return {
    detail: options.description,
    stay: options.duration,
    action: options.action
      ? { label: options.action.label, onPress: options.action.onClick }
      : undefined,
  };
}

function say(text: string, options?: LegacyOptions) {
  return glassToast(text, adapt(options));
}

/** Drop-in replacement for the Sonner calls used across the app. */
export const toast = Object.assign(say, {
  success: say,
  error: say,
  message: say,
  info: say,
  warning: say,
});
