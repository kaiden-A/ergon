"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const badgeVariants = cva(
  "inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none",
  {
    variants: {
      tone: {
        neutral: "border-line bg-tint/[0.045] text-muted",
        mint: "border-mint/25 bg-mint/10 text-mint",
        info: "border-info/25 bg-info/10 text-info",
        violet: "border-violet/25 bg-violet/10 text-violet",
        amber: "border-amber/25 bg-amber/10 text-amber",
        coral: "border-coral/25 bg-coral/10 text-coral",
        rose: "border-rose/25 bg-rose/10 text-rose",
        outline: "border-line-strong bg-transparent text-ink",
      },
      size: {
        sm: "px-1.5 py-0.5 text-[10px]",
        md: "px-2 py-0.5",
        lg: "px-2.5 py-1 text-[11px]",
      },
    },
    defaultVariants: {
      tone: "neutral",
      size: "md",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, size, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone, size }), className)} {...props} />
  );
}
