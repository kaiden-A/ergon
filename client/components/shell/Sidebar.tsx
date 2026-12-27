"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { RotateCcw } from "lucide-react";
import { Brand } from "@/components/shell/Brand";
import {
  getActiveSprint,
  getPendingPlanReviews,
  getTeamSprintIds,
  getUser,
} from "@/lib/domain";
import { fmtDateTime } from "@/lib/format";
import { navForRole } from "@/lib/navigation";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function Sidebar({
  onNavigate,
  onReset,
}: {
  onNavigate?: () => void;
  onReset: () => void;
}) {
  const pathname = usePathname();
  const state = useAppStore();
  const user = getUser(state, state.currentUserId) ?? state.users[0];
  const items = navForRole(user.role);
  const work = items.filter((item) => item.group === "work");
  const team = items.filter((item) => item.group === "team");
  const footer = items.filter((item) => item.group === "footer");
  const sprint = getActiveSprint(state);
  const teamSprintIds = getTeamSprintIds(state);
  const pendingPlans = getPendingPlanReviews(state).filter(
    (plan) => !(user.role === "lead" && plan.userId === user.id),
  ).length;
  const pendingApprovals = state.approvals.filter(
    (approval) =>
      approval.status === "pending" &&
      teamSprintIds.has(approval.sprintId) &&
      !(user.role === "lead" && approval.requesterId === user.id),
  ).length;
  const badgeFor = (href: string): number => {
    if (href !== "/approvals") return 0;
    if (user.role === "supervisor" || user.role === "lead") {
      return pendingPlans + pendingApprovals;
    }
    return 0;
  };

  const renderItem = (item: (typeof items)[number]) => {
    const active =
      item.href === "/"
        ? pathname === "/"
        : pathname === item.href || pathname.startsWith(`${item.href}/`);
    const Icon = item.icon;
    const badge = badgeFor(item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
          active
            ? "bg-control text-ink"
            : "text-muted hover:bg-tint/[0.045] hover:text-ink",
        )}
      >
        <Icon
          className={cn(
            "size-4 shrink-0",
            active ? "text-mint" : "text-faint group-hover:text-muted",
          )}
          aria-hidden="true"
        />
        <span className="truncate">{item.label}</span>
        {badge > 0 ? (
          <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-mint/10 px-1.5 font-mono text-[10px] font-medium tabular-nums text-mint">
            {badge}
          </span>
        ) : null}
      </Link>
    );
  };

  return (
    <aside className="flex h-full min-h-0 flex-col border-r border-line bg-rail">
      <div className="flex items-center px-5 pb-5 pt-5">
        <Brand onClick={onNavigate} />
      </div>

      <nav
        aria-label="Primary navigation"
        className="min-h-0 flex-1 overflow-y-auto px-3 pb-4"
      >
        <div className="space-y-0.5">{work.map(renderItem)}</div>
        {team.length > 0 ? (
          <>
            <div className="my-3 h-px bg-line" />
            <div className="space-y-0.5">{team.map(renderItem)}</div>
          </>
        ) : null}
      </nav>

      <div className="border-t border-line px-3 pb-4 pt-3">
        <div className="space-y-0.5">{footer.map(renderItem)}</div>
        <div className="mt-2 flex items-center justify-between gap-2 px-3 pt-1">
          <span className="min-w-0 truncate text-[11px] text-faint">
            {sprint ? `${sprint.code} · ${fmtDateTime(state.demoNow, "EEE d MMM")}` : "No sprint yet"}
          </span>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[11px] text-faint transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Reset
          </button>
        </div>
      </div>
    </aside>
  );
}
