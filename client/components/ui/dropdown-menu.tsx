"use client";

import * as React from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { useGlassPortalContainer } from "@/components/glass/ergon-scene";
import { GlassPane } from "@/components/neoteric/glass-pane";
import { cn } from "@/lib/utils";

export const DropdownMenu = DropdownPrimitive.Root;
export const DropdownMenuTrigger = DropdownPrimitive.Trigger;
export const DropdownMenuGroup = DropdownPrimitive.Group;
export const DropdownMenuSeparator = ({
  className,
}: {
  className?: string;
}) => (
  <DropdownPrimitive.Separator
    className={cn("my-1.5 h-px bg-line", className)}
  />
);

export function DropdownMenuContent({
  className,
  align = "end",
  sideOffset = 6,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownPrimitive.Content>) {
  const portalContainer = useGlassPortalContainer();
  return (
    <DropdownPrimitive.Portal container={portalContainer ?? undefined}>
      <DropdownPrimitive.Content
        asChild
        align={align}
        sideOffset={sideOffset}
        {...props}
      >
        <GlassPane
          radius={20}
          className={cn(
            "animate-pop z-50 min-w-[12rem] p-1.5 focus:outline-none",
            className,
          )}
        >
          {children}
        </GlassPane>
      </DropdownPrimitive.Content>
    </DropdownPrimitive.Portal>
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownPrimitive.Label>) {
  return (
    <DropdownPrimitive.Label
      className={cn(
        "px-2.5 pb-1.5 pt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-faint",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuItem({
  className,
  tone = "default",
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownPrimitive.Item> & {
  tone?: "default" | "danger";
}) {
  return (
    <DropdownPrimitive.Item
      className={cn(
        "relative flex cursor-default select-none items-center gap-2.5 rounded-[12px] px-2.5 py-2 text-[13px] leading-none outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-tint/[0.1]",
        tone === "danger"
          ? "text-coral data-[highlighted]:bg-coral/10"
          : "text-ink",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuRadioGroup(
  props: React.ComponentPropsWithoutRef<typeof DropdownPrimitive.RadioGroup>,
) {
  return <DropdownPrimitive.RadioGroup {...props} />;
}

export function DropdownMenuRadioItem({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownPrimitive.RadioItem>) {
  return (
    <DropdownPrimitive.RadioItem
      className={cn(
        "relative flex cursor-default select-none items-center gap-2.5 rounded-[12px] py-2 pl-2.5 pr-8 text-[13px] leading-none text-ink outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-40 data-[highlighted]:bg-tint/[0.1]",
        className,
      )}
      {...props}
    >
      {props.children}
    </DropdownPrimitive.RadioItem>
  );
}

export function DropdownMenuRadioIndicator() {
  return (
    <DropdownPrimitive.ItemIndicator className="absolute right-2 inline-flex items-center justify-center">
      <span className="size-1.5 rounded-full bg-mint" />
    </DropdownPrimitive.ItemIndicator>
  );
}
