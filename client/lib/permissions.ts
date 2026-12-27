import type { Role } from "@/lib/types";

export type Permission =
  | "view_workspace"
  | "view_planning"
  | "view_approvals"
  | "view_insights"
  | "edit_tasks"
  | "review_plans"
  | "decide_approvals"
  | "manage_sprints"
  | "create_approval_requests"
  | "manage_settings"
  | "manage_people"
  | "manage_gamification"
  | "start_retrospective"
  | "manage_timeline";

/** Lead developers are developers too: they plan, build, and raise requests. */
export function isDeveloperRole(role: Role): boolean {
  return role === "developer" || role === "lead";
}

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  developer: [
    "view_workspace",
    "view_planning",
    "edit_tasks",
    "create_approval_requests",
  ],
  supervisor: [
    "view_approvals",
    "view_insights",
    "review_plans",
    "decide_approvals",
    "manage_timeline",
  ],
  lead: [
    "view_workspace",
    "view_planning",
    "view_approvals",
    "view_insights",
    "edit_tasks",
    "review_plans",
    "decide_approvals",
    "create_approval_requests",
    "manage_sprints",
    "start_retrospective",
    "manage_settings",
    "manage_people",
    "manage_gamification",
    "manage_timeline",
  ],
};

export function can(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasPermission(permissions: Permission[], permission: Permission): boolean {
  return permissions.includes(permission);
}

export const PERMISSION_MATRIX: {
  label: string;
  description: string;
  roles: Record<Role, boolean | "scoped">;
}[] = [
  {
    label: "Own weekly plans",
    description: "Shape commitments, submit them for review, and complete reflections.",
    roles: { lead: true, supervisor: false, developer: true },
  },
  {
    label: "Edit and move sprint tasks",
    description: "Create tasks, move them across the board, and add updates.",
    roles: { lead: true, supervisor: false, developer: true },
  },
  {
    label: "Run sprints and retrospectives",
    description: "Define sprint objectives, assign responsibilities, and open retrospectives.",
    roles: { lead: true, supervisor: false, developer: false },
  },
  {
    label: "Review plans and decide approvals",
    description: "Approve, reject, or request changes on plans and approval requests. Never your own.",
    roles: { lead: true, supervisor: true, developer: false },
  },
  {
    label: "Raise approval requests",
    description: "Escalate scope, architecture, cost, or production changes for a decision.",
    roles: { lead: true, supervisor: false, developer: true },
  },
  {
    label: "View team insights",
    description: "See participation, blockers, objectives, and retrospectives.",
    roles: { lead: true, supervisor: true, developer: false },
  },
  {
    label: "Shape the team timeline",
    description: "Set six-month phases, highlight the current focus, and send phase email reminders.",
    roles: { lead: true, supervisor: true, developer: false },
  },
  {
    label: "Manage people, rules, and workspace",
    description: "Create teams, invite members, assign roles, and configure schedules and XP.",
    roles: { lead: true, supervisor: false, developer: false },
  },
];
