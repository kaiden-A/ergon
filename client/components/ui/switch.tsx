"use client";

import { cn } from "@/lib/utils";

export function Switch({
  checked,
  onCheckedChange,
  disabled,
  label,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  label: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:cursor-not-allowed disabled:opacity-40",
        checked
          ? "border-mint/40 bg-mint"
          : "border-line-strong bg-tint/[0.07]",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "block size-3.5 rounded-full shadow-sm transition-transform duration-150",
          checked
            ? "translate-x-[17px] bg-accent-contrast"
            : "translate-x-[3px] bg-muted",
        )}
      />
    </button>
  );
}
