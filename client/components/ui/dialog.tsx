"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useGlassPortalContainer } from "@/components/glass/ergon-scene";
import { GlassPane } from "@/components/neoteric/glass-pane";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;
export const DialogTitle = DialogPrimitive.Title;
export const DialogDescription = DialogPrimitive.Description;

function Overlay() {
  return (
    <DialogPrimitive.Overlay className="animate-fade-in fixed inset-0 z-50 bg-overlay backdrop-blur-[2px]" />
  );
}

function CloseButton({ className }: { className?: string }) {
  return (
    <DialogPrimitive.Close
      className={cn(
        "absolute right-4 top-4 z-10 inline-flex size-8 items-center justify-center rounded-[11px] text-muted transition-colors hover:bg-tint/[0.09] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
        className,
      )}
      aria-label="Close dialog"
    >
      <X className="size-4" aria-hidden="true" />
    </DialogPrimitive.Close>
  );
}

export function DialogContent({
  className,
  children,
  hideClose,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  hideClose?: boolean;
}) {
  const flush = className?.split(/\s+/).includes("p-0");
  const portalContainer = useGlassPortalContainer();
  return (
    <DialogPrimitive.Portal container={portalContainer ?? undefined}>
      <Overlay />
      <DialogPrimitive.Content asChild {...props}>
        <GlassPane
          radius={28}
          style={{ position: "fixed" }}
          className={cn(
            "animate-dialog fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[calc(100vw-1.5rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto focus:outline-none",
            flush ? "p-0" : "p-5 sm:p-6",
            className,
          )}
        >
          {children}
          {hideClose ? null : <CloseButton />}
        </GlassPane>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function SheetContent({
  className,
  children,
  side = "right",
  hideClose,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  side?: "left" | "right";
  hideClose?: boolean;
}) {
  const portalContainer = useGlassPortalContainer();
  return (
    <DialogPrimitive.Portal container={portalContainer ?? undefined}>
      <Overlay />
      <DialogPrimitive.Content asChild {...props}>
        <GlassPane
          radius={28}
          style={{ position: "fixed" }}
          className={cn(
            "z-50 flex w-[calc(100vw-1rem)] flex-col overflow-hidden focus:outline-none",
            "bottom-2 top-2",
            side === "right"
              ? "animate-sheet-right right-2 max-w-md"
              : "animate-sheet-left left-2 max-w-[310px]",
            className,
          )}
        >
          {children}
          {hideClose ? null : <CloseButton className="right-4 top-4" />}
        </GlassPane>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

export function DialogHeader({
  title,
  description,
  eyebrow,
  className,
  titleClassName,
}: {
  title: string;
  description?: string;
  eyebrow?: string;
  className?: string;
  titleClassName?: string;
}) {
  return (
    <div className={cn("pr-8", className)}>
      {eyebrow ? <p className="eyebrow text-mint">{eyebrow}</p> : null}
      <DialogTitle
        className={cn(
          "serif-accent mt-1.5 text-2xl leading-[1.1] text-ink",
          titleClassName,
        )}
      >
        {title}
      </DialogTitle>
      {description ? (
        <DialogDescription className="mt-2 text-[13px] leading-relaxed text-muted">
          {description}
        </DialogDescription>
      ) : null}
    </div>
  );
}
