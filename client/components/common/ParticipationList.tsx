"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { PlanStatusPill } from "@/components/common/Meta";
import {
  getCommitmentsForPlan,
  getDevelopers,
  getPlan,
  getPlanStatus,
  getReviewStatusForUserWeek,
  getSprint,
  getResponsibilitiesForUser,
} from "@/lib/domain";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function ParticipationList({
  sprintId,
  weekStart,
  reviewWeekStart,
  className,
}: {
  sprintId: string;
  weekStart: string;
  reviewWeekStart?: string;
  className?: string;
}) {
  const state = useAppStore();
  const sprint = getSprint(state, sprintId);
  if (!sprint) return null;
  const developers = getDevelopers(state);

  return (
    <div className={cn("w-full", className)}>
      <div className="hidden grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)_18px] gap-3 border-b border-line px-3 pb-2 font-mono text-[9.5px] uppercase tracking-[0.13em] text-faint sm:grid">
        <span>Developer</span>
        <span>This week&apos;s plan</span>
        <span>Last week&apos;s reflection</span>
        <span className="sr-only">Open profile</span>
      </div>
      <div className="divide-y divide-line">
        {developers.map((developer) => {
          const plan = getPlan(state, developer.id, sprintId, weekStart);
          const commitments = getCommitmentsForPlan(state, plan?.id);
          const planStatus = getPlanStatus(plan, commitments);
          const reviewStatus = reviewWeekStart
            ? getReviewStatusForUserWeek(state, developer.id, sprintId, reviewWeekStart)
            : "not_started";
          const responsibility = getResponsibilitiesForUser(state, developer.id, sprintId)[0];
          return (
            <Link
              key={developer.id}
              href={`/team/${developer.id}`}
              className="group grid grid-cols-1 gap-2.5 rounded-xl px-3 py-3 transition-colors hover:bg-tint/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 sm:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1fr)_18px] sm:items-center sm:gap-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <Avatar name={developer.name} tone={developer.avatarTone} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-[13px] font-medium text-ink">
                    {developer.name}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-faint">
                    {responsibility?.title ?? developer.title}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:block">
                <span className="w-[82px] shrink-0 font-mono text-[9px] uppercase tracking-[0.1em] text-faint sm:hidden">
                  Plan
                </span>
                <PlanStatusPill status={planStatus} />
                {commitments.length > 0 ? (
                  <span className="font-mono text-[10px] text-faint sm:mt-1 sm:block">
                    {commitments.length} commitment{commitments.length === 1 ? "" : "s"}
                    {plan?.submittedAt ? ` · ${plan.status === "changes_requested" ? "needs revision" : "submitted"}` : ""}
                  </span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:block">
                <span className="w-[82px] shrink-0 font-mono text-[9px] uppercase tracking-[0.1em] text-faint sm:hidden">
                  Reflection
                </span>
                {reviewStatus === "submitted" ? (
                  <Badge tone="mint">Submitted</Badge>
                ) : reviewStatus === "draft" ? (
                  <Badge tone="amber">Draft in progress</Badge>
                ) : (
                  <Badge tone="neutral">Not started</Badge>
                )}
              </div>
              <ChevronRight
                className="hidden size-3.5 text-faint transition-colors group-hover:text-mint sm:block"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </div>
    </div>
  );
}
