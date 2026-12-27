"use client";

import { WandSparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * Prototype helper: fills only empty fields with a sensible draft.
 * It is a plain type="button" so it never submits the surrounding form.
 */
export function FillForMe({
  onFill,
  description = "In a hurry? ERGON can draft the empty boxes. Anything you typed stays.",
  className,
}: {
  onFill: () => void;
  description?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-mint/20 bg-mint/[0.045] px-3.5 py-2.5",
        className,
      )}
    >
      <p className="min-w-0 flex-1 text-[11.5px] leading-relaxed text-muted">{description}</p>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={onFill}
        title="Prototype helper: fills empty fields with a sensible suggestion. Edit anything before saving."
        className="border-mint/25 bg-surface/50 text-mint hover:border-mint/45 hover:bg-mint/10"
      >
        <WandSparkles aria-hidden="true" />
        Fill for me
      </Button>
    </div>
  );
}
