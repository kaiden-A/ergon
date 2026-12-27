import Link from "next/link";
import { CalendarDays, Lightbulb } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import {
  APPROVAL_STATUS_META,
  PLAN_STATUS_META,
  PRIORITY_META,
  REVIEW_OUTCOME_META,
  TASK_STATUS_META,
  TONE_CHIP,
  fmtDate,
} from "@/lib/format";
import type {
  ApprovalStatus,
  GoalTone,
  PlanStatus,
  Priority,
  ReviewOutcome,
  TaskStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const PILL_BASE =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-none";

export function TaskStatusPill({
  status,
  className,
}: {
  status: TaskStatus;
  className?: string;
}) {
  const meta = TASK_STATUS_META[status];
  return (
    <span className={cn(PILL_BASE, meta.pill, className)}>
      <span className={cn("size-1.5 rounded-full", meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function PriorityBadge({
  priority,
  className,
}: {
  priority: Priority;
  className?: string;
}) {
  const meta = PRIORITY_META[priority];
  return (
    <span className={cn(PILL_BASE, meta.className, className)}>
      {meta.label}
    </span>
  );
}

export function PlanStatusPill({
  status,
  className,
}: {
  status: PlanStatus;
  className?: string;
}) {
  const meta = PLAN_STATUS_META[status];
  return (
    <span className={cn(PILL_BASE, meta.pill, className)}>
      <span className={cn("size-1.5 rounded-full", meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function ApprovalStatusPill({
  status,
  className,
}: {
  status: ApprovalStatus;
  className?: string;
}) {
  const meta = APPROVAL_STATUS_META[status];
  return (
    <span className={cn(PILL_BASE, meta.pill, className)}>
      <span className={cn("size-1.5 rounded-full", meta.dot)} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function ReviewOutcomePill({
  outcome,
  short,
  className,
}: {
  outcome: ReviewOutcome;
  short?: boolean;
  className?: string;
}) {
  const meta = REVIEW_OUTCOME_META[outcome];
  return (
    <span className={cn(PILL_BASE, meta.pill, className)}>
      {short ? meta.short : meta.label}
    </span>
  );
}

export function TonePill({
  tone = "mint",
  children,
  className,
}: {
  tone?: GoalTone;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={cn(PILL_BASE, TONE_CHIP[tone], className)}>{children}</span>
  );
}

export function SelfStartedBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border border-violet/20 bg-violet/10 px-1.5 py-0.5 font-mono text-[9px] font-medium uppercase leading-none tracking-[0.06em] text-violet",
        className,
      )}
    >
      <Lightbulb className="size-2.5" aria-hidden="true" />
      Self-started
    </span>
  );
}

export function ResponsibilityChip({
  title,
  color = "mint",
  className,
}: {
  title: string;
  color?: GoalTone;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-[11px] text-muted", className)}>
      <span
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          color === "mint"
            ? "bg-mint"
            : color === "sky"
              ? "bg-info"
              : color === "violet"
                ? "bg-violet"
                : color === "amber"
                  ? "bg-amber"
                  : "bg-coral",
        )}
        aria-hidden="true"
      />
      <span className="truncate">{title}</span>
    </span>
  );
}

export function SprintChip({
  code,
  name,
  href,
  className,
}: {
  code: string;
  name?: string;
  href?: string;
  className?: string;
}) {
  const content = (
    <>
      <span className="rounded-full border border-line bg-tint/[0.045] px-1.5 py-0.5 font-mono text-[9px] text-muted">
        {code}
      </span>
      {name ? <span className="truncate">{name}</span> : null}
    </>
  );
  const classes = cn(
    "inline-flex min-w-0 items-center gap-1.5 rounded-full border border-line bg-tint/[0.03] px-1.5 py-1 text-[11px] text-muted",
    href && "transition-colors hover:border-line-strong hover:text-ink",
    className,
  );
  return href ? (
    <Link href={href} className={classes}>
      {content}
    </Link>
  ) : (
    <span className={classes}>{content}</span>
  );
}

export function DueDate({
  date,
  done,
  today,
  className,
}: {
  date?: string;
  done?: boolean;
  today?: string;
  className?: string;
}) {
  if (!date) return null;
  const overdue = !done && today ? date < today : false;
  const dueToday = !done && today ? date === today : false;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-mono text-[10px] tracking-[0.02em]",
        overdue ? "text-coral" : dueToday ? "text-amber" : "text-faint",
        className,
      )}
      title={overdue ? "Overdue" : dueToday ? "Due today" : "Due date"}
    >
      <CalendarDays className="size-3" aria-hidden="true" />
      {fmtDate(date, "EEE d MMM")}
    </span>
  );
}

export function Assignee({
  name,
  tone,
  size = "xs",
}: {
  name?: string;
  tone?: React.ComponentProps<typeof Avatar>["tone"];
  size?: React.ComponentProps<typeof Avatar>["size"];
}) {
  if (!name) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] text-faint">
        <span className="inline-flex size-5 items-center justify-center rounded-full border border-dashed border-line-strong font-mono text-[9px]">
          ?
        </span>
        Unassigned
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
      <Avatar name={name} tone={tone} size={size} />
      <span className="max-w-[100px] truncate">{name.split(" ")[0]}</span>
    </span>
  );
}
