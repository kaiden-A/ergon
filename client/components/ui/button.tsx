"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg text-[13px] font-medium leading-none transition-[background-color,border-color,color,opacity,transform,box-shadow] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/70 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-mint text-accent-contrast hover:brightness-110 active:brightness-95",
        secondary:
          "border border-line bg-transparent text-ink hover:border-line-strong hover:bg-tint/[0.05]",
        outline:
          "border border-line-strong bg-transparent text-ink hover:bg-tint/[0.05]",
        ghost: "text-muted hover:bg-tint/[0.06] hover:text-ink",
        subtle: "bg-tint/[0.055] text-ink hover:bg-tint/[0.085]",
        danger:
          "border border-coral/25 bg-coral/10 text-coral hover:bg-coral/15",
        info: "border border-info/25 bg-info/10 text-info hover:bg-info/15",
        mintGhost: "text-mint hover:bg-mint/10",
      },
      size: {
        sm: "h-8 gap-1.5 px-3 text-xs [&_svg]:size-3.5",
        md: "h-9 px-3.5 [&_svg]:size-4",
        lg: "h-10 px-4 [&_svg]:size-4",
        icon: "size-9 [&_svg]:size-4",
        "icon-sm": "size-8 [&_svg]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({
  className,
  variant,
  size,
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  );
}
