import {
  addDays,
  differenceInCalendarDays,
  differenceInMinutes,
  format,
  parseISO,
} from "date-fns";
import type {
  ApprovalKind,
  ApprovalStatus,
  AvatarTone,
  GoalTone,
  PlanStatus,
  Priority,
  ReviewOutcome,
  Role,
  TaskStatus,
} from "@/lib/types";

export const DEMO_NOW = "2027-01-04T09:40:00";

export function toISODate(date: Date): string {
  return format(date, "yyyy-MM-dd");
}

export function toISODateTime(date: Date): string {
  return format(date, "yyyy-MM-dd'T'HH:mm:ss");
}

export function fmtDate(value: string, pattern = "d MMM"): string {
  return format(parseISO(value), pattern);
}

export function fmtDateTime(value: string, pattern = "d MMM · HH:mm"): string {
  return format(parseISO(value), pattern);
}

export function addDaysISO(value: string, amount: number): string {
  return toISODate(addDays(parseISO(value), amount));
}

export function addMinutesISO(value: string, amount: number): string {
  const date = parseISO(value);
  date.setMinutes(date.getMinutes() + amount);
  return toISODateTime(date);
}

/** Whole calendar days from `from` to `to`; negative when `to` is earlier. */
export function dayDiff(to: string, from: string): number {
  return differenceInCalendarDays(parseISO(to), parseISO(from));
}

export function dateOnly(value: string): string {
  return value.slice(0, 10);
}

export function isDateBefore(a: string, b: string): boolean {
  return parseISO(a).getTime() < parseISO(b).getTime();
}

export function formatDateRange(start: string, end: string): string {
  const a = parseISO(start);
  const b = parseISO(end);
  if (a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth()) {
    return `${format(a, "d")}–${format(b, "d MMM yyyy")}`;
  }
  return `${format(a, "d MMM")} – ${format(b, "d MMM yyyy")}`;
}

export function relativeTime(iso: string, now: string): string {
  const minutes = differenceInMinutes(parseISO(now), parseISO(iso));
  if (minutes <= 0) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`;
  const days = Math.floor(minutes / (60 * 24));
  if (days < 7) return `${days}d ago`;
  return format(parseISO(iso), "d MMM");
}

export function eachDay(start: string, end: string): string[] {
  const days: string[] = [];
  let cursor = start;
  for (let i = 0; i < 14 && cursor <= end; i += 1) {
    days.push(cursor);
    cursor = addDaysISO(cursor, 1);
  }
  return days;
}

export const TASK_STATUSES: TaskStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "done",
];

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; short: string; dot: string; pill: string; weight: number }
> = {
  backlog: {
    label: "Backlog",
    short: "Backlog",
    dot: "bg-faint",
    pill: "border-line bg-white/[0.03] text-muted",
    weight: 0,
  },
  todo: {
    label: "Todo",
    short: "Todo",
    dot: "bg-muted",
    pill: "border-white/10 bg-white/[0.05] text-ink",
    weight: 10,
  },
  in_progress: {
    label: "In progress",
    short: "In progress",
    dot: "bg-info",
    pill: "border-info/25 bg-info/10 text-info",
    weight: 50,
  },
  in_review: {
    label: "In review",
    short: "Review",
    dot: "bg-violet",
    pill: "border-violet/25 bg-violet/10 text-violet",
    weight: 80,
  },
  done: {
    label: "Done",
    short: "Done",
    dot: "bg-mint",
    pill: "border-mint/25 bg-mint/10 text-mint",
    weight: 100,
  },
};

export const PRIORITY_META: Record<
  Priority,
  { label: string; className: string; rank: number }
> = {
  low: {
    label: "Low",
    className: "border-line bg-white/[0.03] text-muted",
    rank: 0,
  },
  medium: {
    label: "Medium",
    className: "border-info/20 bg-info/10 text-info",
    rank: 1,
  },
  high: {
    label: "High",
    className: "border-amber/20 bg-amber/10 text-amber",
    rank: 2,
  },
  urgent: {
    label: "Urgent",
    className: "border-coral/25 bg-coral/10 text-coral",
    rank: 3,
  },
};

export const PLAN_STATUS_META: Record<
  PlanStatus,
  { label: string; pill: string; dot: string }
> = {
  not_started: {
    label: "Not started",
    pill: "border-line bg-white/[0.03] text-muted",
    dot: "bg-faint",
  },
  draft: {
    label: "Draft",
    pill: "border-white/10 bg-white/[0.05] text-ink",
    dot: "bg-muted",
  },
  submitted: {
    label: "In review",
    pill: "border-info/25 bg-info/10 text-info",
    dot: "bg-info",
  },
  changes_requested: {
    label: "Changes requested",
    pill: "border-amber/25 bg-amber/10 text-amber",
    dot: "bg-amber",
  },
  approved: {
    label: "Approved",
    pill: "border-mint/25 bg-mint/10 text-mint",
    dot: "bg-mint",
  },
};

export const APPROVAL_STATUS_META: Record<
  ApprovalStatus,
  { label: string; pill: string; dot: string }
> = {
  pending: {
    label: "Pending",
    pill: "border-amber/25 bg-amber/10 text-amber",
    dot: "bg-amber",
  },
  approved: {
    label: "Approved",
    pill: "border-mint/25 bg-mint/10 text-mint",
    dot: "bg-mint",
  },
  rejected: {
    label: "Rejected",
    pill: "border-coral/25 bg-coral/10 text-coral",
    dot: "bg-coral",
  },
  changes_requested: {
    label: "Changes requested",
    pill: "border-amber/25 bg-amber/10 text-amber",
    dot: "bg-amber",
  },
};

export const APPROVAL_KIND_LABELS: Record<ApprovalKind, string> = {
  scope_change: "Scope change",
  new_feature: "New feature",
  architecture: "Architecture",
  cost: "Infrastructure cost",
  production: "Production-critical",
};

export const APPROVAL_ACTION_LABELS = {
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  changes_requested: "Changes requested",
  commented: "Commented",
} as const;

export const REVIEW_OUTCOME_META: Record<
  ReviewOutcome,
  { label: string; pill: string; short: string }
> = {
  completed: {
    label: "Completed",
    short: "Completed",
    pill: "border-mint/25 bg-mint/10 text-mint",
  },
  partial: {
    label: "Partly completed",
    short: "Partly",
    pill: "border-amber/25 bg-amber/10 text-amber",
  },
  not_completed: {
    label: "Not completed",
    short: "Not done",
    pill: "border-coral/25 bg-coral/10 text-coral",
  },
};

export const ROLE_LABELS: Record<Role, string> = {
  developer: "Developer",
  supervisor: "Supervisor",
  lead: "Lead Developer",
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  developer:
    "Owns their execution: weekly plans, tasks, blockers, reviews, and ideas.",
  supervisor:
    "Non-technical oversight: reviews weekly plans, decides approval requests, and follows team signals.",
  lead: "Leads delivery and still builds: creates teams and sprints, runs the board, sets workspace rules, reviews teammates' plans and requests, and owns weekly plans and tasks like a developer.",
};

export const TONE_CHIP: Record<GoalTone, string> = {
  mint: "border-mint/20 bg-mint/10 text-mint",
  sky: "border-info/20 bg-info/10 text-info",
  violet: "border-violet/20 bg-violet/10 text-violet",
  amber: "border-amber/20 bg-amber/10 text-amber",
  coral: "border-coral/20 bg-coral/10 text-coral",
};

export const TONE_BAR: Record<GoalTone, string> = {
  mint: "bg-mint",
  sky: "bg-info",
  violet: "bg-violet",
  amber: "bg-amber",
  coral: "bg-coral",
};

export const AVATAR_TONE: Record<AvatarTone, string> = {
  mint: "bg-[#8DE2B0] text-[#07130D]",
  sky: "bg-[#9BAEFF] text-[#0B1020]",
  violet: "bg-[#B9A6FF] text-[#160F26]",
  amber: "bg-[#F2B45E] text-[#201407]",
  coral: "bg-[#FF8A80] text-[#240B08]",
  rose: "bg-[#F18FBF] text-[#260B18]",
  slate: "bg-[#35463E] text-[#EFF4F0]",
};

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function firstName(name: string): string {
  return name.split(" ")[0] ?? name;
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return `${count} ${count === 1 ? singular : (plural ?? `${singular}s`)}`;
}

export function humanList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}
