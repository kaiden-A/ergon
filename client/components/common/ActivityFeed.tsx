"use client";

import Link from "next/link";
import {
  AlertTriangle,
  Award,
  CalendarRange,
  CheckSquare,
  Flag,
  NotebookPen,
  RotateCcw,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { getActivity, getUserName } from "@/lib/domain";
import { firstName, relativeTime } from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { ActivityKind } from "@/lib/types";
import { cn } from "@/lib/utils";

const KIND_META: Record<
  ActivityKind,
  { icon: typeof CheckSquare; className: string }
> = {
  task: { icon: CheckSquare, className: "border-mint/15 bg-mint/[0.07] text-mint" },
  plan: { icon: CalendarRange, className: "border-info/15 bg-info/[0.08] text-info" },
  approval: { icon: ShieldCheck, className: "border-amber/15 bg-amber/[0.08] text-amber" },
  blocker: { icon: AlertTriangle, className: "border-coral/15 bg-coral/[0.08] text-coral" },
  review: { icon: NotebookPen, className: "border-violet/15 bg-violet/[0.08] text-violet" },
  sprint: { icon: Flag, className: "border-mint/15 bg-mint/[0.07] text-mint" },
  retro: { icon: RotateCcw, className: "border-violet/15 bg-violet/[0.08] text-violet" },
  people: { icon: UserPlus, className: "border-info/15 bg-info/[0.08] text-info" },
  achievement: { icon: Award, className: "border-amber/15 bg-amber/[0.08] text-amber" },
};

export function ActivityFeed({
  limit = 8,
  className,
  showActorAvatar = true,
}: {
  limit?: number;
  className?: string;
  showActorAvatar?: boolean;
}) {
  const state = useAppStore();
  const events = getActivity(state, limit);
  if (events.length === 0) {
    return (
      <EmptyState
        icon={Flag}
        title="Quiet so far"
        description="Updates from planning, the board, and approvals will show up here."
      />
    );
  }
  return (
    <ol className={cn("space-y-0.5", className)}>
      {events.map((event) => {
        const meta = KIND_META[event.kind] ?? KIND_META.task;
        const Icon = meta.icon;
        const inner = (
          <>
            <span className="relative mt-0.5 shrink-0">
              {showActorAvatar ? (
                <Avatar name={getUserName(state, event.actorId)} size="sm" />
              ) : (
                <span
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-full border",
                    meta.className,
                  )}
                >
                  <Icon className="size-3.5" aria-hidden="true" />
                </span>
              )}
              {showActorAvatar ? (
                <span
                  className={cn(
                    "absolute -bottom-0.5 -right-0.5 inline-flex size-3.5 items-center justify-center rounded-full border border-surface",
                    meta.className,
                  )}
                >
                  <Icon className="size-2" aria-hidden="true" />
                </span>
              ) : null}
            </span>
            <span className="min-w-0 flex-1 text-[12.5px] leading-relaxed text-muted">
              <span className="font-medium text-ink">
                {firstName(getUserName(state, event.actorId))}
              </span>{" "}
              {event.text}
              <span className="ml-1.5 whitespace-nowrap font-mono text-[10px] text-faint">
                {relativeTime(event.at, state.demoNow)}
              </span>
            </span>
          </>
        );
        return (
          <li key={event.id}>
            {event.href ? (
              <Link
                href={event.href}
                className="group flex items-start gap-2.5 rounded-xl px-2 py-2 transition-colors hover:bg-tint/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                {inner}
              </Link>
            ) : (
              <div className="flex items-start gap-2.5 px-2 py-2">{inner}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
