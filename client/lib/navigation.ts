import {
  Award,
  Building2,
  CalendarRange,
  ChartNoAxesColumn,
  ClipboardCheck,
  LayoutDashboard,
  Milestone,
  PanelsTopLeft,
  Settings,
  SquareKanban,
  Trophy,
  type LucideIcon,
} from "lucide-react";
import { can, type Permission } from "@/lib/permissions";
import type { Role } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  group: "work" | "team" | "footer";
  permission?: Permission;
  description: string;
  /** Routable but not shown in navigation (for example weekly Planning, opened from Overview). */
  hidden?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Overview",
    shortLabel: "Overview",
    icon: LayoutDashboard,
    group: "work",
    description: "Your sprint at a glance",
  },
  {
    href: "/workspace",
    label: "Workspace",
    shortLabel: "Workspace",
    icon: Building2,
    group: "work",
    description: "All teams and the active team context",
  },
  {
    href: "/my-tasks",
    label: "My tasks",
    shortLabel: "Tasks",
    icon: PanelsTopLeft,
    group: "work",
    permission: "view_workspace",
    description: "Ownership and active work",
  },
  {
    href: "/board",
    label: "Board",
    shortLabel: "Board",
    icon: SquareKanban,
    group: "work",
    description: "Sprint work in motion",
  },
  {
    href: "/timeline",
    label: "Timeline",
    shortLabel: "Timeline",
    icon: Milestone,
    group: "work",
    description: "Six-month roadmap and where we are now",
  },
  {
    href: "/planning",
    label: "Planning",
    shortLabel: "Planning",
    icon: CalendarRange,
    group: "work",
    permission: "view_planning",
    description: "Weekly commitments and reflection",
    hidden: true,
  },
  {
    href: "/approvals",
    label: "Approvals",
    shortLabel: "Approvals",
    icon: ClipboardCheck,
    group: "team",
    permission: "view_approvals",
    description: "Plans, requests, and decisions",
  },
  {
    href: "/insights",
    label: "Insights",
    shortLabel: "Insights",
    icon: ChartNoAxesColumn,
    group: "team",
    permission: "view_insights",
    description: "Team signals",
  },
  {
    href: "/achievements",
    label: "Achievements",
    shortLabel: "Achievements",
    icon: Trophy,
    group: "team",
    description: "Momentum, consistency, and craft",
  },
  {
    href: "/settings",
    label: "Settings",
    shortLabel: "Settings",
    icon: Settings,
    group: "footer",
    description: "Workspace and preferences",
  },
];

export function navForRole(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) => {
    if (item.hidden) return false;
    if (item.href === "/settings") return true;
    if (!item.permission) return true;
    return can(role, item.permission);
  });
}

export function isPathAllowed(role: Role, pathname: string): boolean {
  if (pathname.startsWith("/team/")) return true;
  const item = NAV_ITEMS.find((entry) =>
    entry.href === "/" ? pathname === "/" : pathname === entry.href || pathname.startsWith(`${entry.href}/`),
  );
  if (!item) return true;
  if (item.href === "/settings") return true;
  if (!item.permission) return true;
  return can(role, item.permission);
}

export function navItemForPath(pathname: string): NavItem | undefined {
  if (pathname.startsWith("/team/")) return undefined;
  return NAV_ITEMS.find((entry) =>
    entry.href === "/" ? pathname === "/" : pathname === entry.href || pathname.startsWith(`${entry.href}/`),
  );
}

export function mobileNavForRole(role: Role): NavItem[] {
  const items = navForRole(role);
  const preferred =
    role === "developer"
      ? ["/", "/workspace", "/board", "/timeline", "/my-tasks"]
      : role === "lead"
        ? ["/", "/workspace", "/board", "/timeline", "/approvals"]
        : ["/", "/workspace", "/timeline", "/approvals", "/insights"];
  return preferred
    .map((href) => items.find((item) => item.href === href))
    .filter((item): item is NavItem => Boolean(item));
}

export const ACHIEVEMENT_ICON_NAMES = [
  "git-commit",
  "calendar-check",
  "flag",
  "wrench",
  "lightbulb",
  "users",
] as const;

export const UTILITY_ICON = Award;
