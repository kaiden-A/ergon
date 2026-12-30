"use client";

import { create } from "zustand";
import { ApiError, apiAction, apiFetch } from "@/lib/api-client";
import type {
  ActionResult,
  AppData,
  ApprovalKind,
  Priority,
  ReviewOutcome,
  Role,
  Settings,
  TaskStatus,
  XpRuleId,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Input shapes the dialogs hand to store actions (server mirror schemas)
// ---------------------------------------------------------------------------

export interface AddTaskInput {
  title: string;
  description?: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId?: string;
  responsibilityId?: string;
  commitmentId?: string;
  objectiveId?: string;
  dueDate?: string;
  labels?: string[];
  selfInitiated?: boolean;
  sprintId?: string;
}

export interface AddCommitmentInput {
  sprintId: string;
  weekStart: string;
  weekEnd: string;
  title: string;
  description?: string;
  expectedOutcome: string;
  priority: Priority;
  effortHours?: number;
  responsibilityId?: string;
  scheduledDate: string;
}

export interface CommitmentPatch {
  title?: string;
  description?: string;
  expectedOutcome?: string;
  priority?: Priority;
  effortHours?: number | null;
  responsibilityId?: string | null;
  scheduledDate?: string;
}

export interface BlockerInput {
  taskId: string;
  description: string;
  reason: string;
  requiredAssistance: string;
  relevantPersonId?: string;
  relevantTeam: string;
}

export interface WeeklyReviewInput {
  planId: string;
  accomplished: string;
  prevented: string;
  improve: string;
  commitmentReviews: {
    commitmentId: string;
    outcome: ReviewOutcome;
    note: string;
    carryForward: boolean;
  }[];
}

export interface ApprovalInput {
  kind: ApprovalKind;
  title: string;
  description: string;
  reason: string;
  impact: string;
  effort: string;
  sprintId: string;
  relatedTaskId?: string;
}

export interface CreateSprintInput {
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  objectives: { title: string; description: string }[];
  assignments: {
    userId: string;
    title: string;
    summary: string;
    expectations: string;
  }[];
}

export interface InviteMemberInput {
  name: string;
  email: string;
  title: string;
  role: Role;
}

export interface SprintIntentInput {
  sprintId: string;
  summary: string;
  milestones: { id?: string; title: string; weekStart: string; done: boolean }[];
}

export interface StartRetroInput {
  sprintId: string;
  summary: string;
  whatWorked: string[];
  whatDidnt: string[];
  experiments: { title: string; ownerId: string }[];
}

export interface TimelinePhaseInput {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  highlighted: boolean;
  notifyOnStart: boolean;
}

export type TimelinePhasePatch = Partial<TimelinePhaseInput>;

export interface ActionResultWithId extends ActionResult {
  id?: string;
  key?: string;
}

// ---------------------------------------------------------------------------
// Server bootstrap payload
// ---------------------------------------------------------------------------

/** GET /api/bootstrap returns the client's AppData shape plus `now` (ISO UTC). */
export type ServerSnapshot = Omit<AppData, "demoNow"> & {
  now: string;
  levels?: { name: string; min: number }[];
};

const ACTIVE_TEAM_KEY = "ergon-active-team-v1";

export function readActiveTeamId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_TEAM_KEY);
  } catch {
    return null;
  }
}

function saveActiveTeamId(teamId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (teamId) window.localStorage.setItem(ACTIVE_TEAM_KEY, teamId);
    else window.localStorage.removeItem(ACTIVE_TEAM_KEY);
  } catch {
    // Storage can be unavailable; the active team still lives in memory.
  }
}

const ACTIVE_PROJECT_KEY = "ergon-active-project-v1";

function readActiveProjectId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

function saveActiveProjectId(projectId: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (projectId) window.localStorage.setItem(ACTIVE_PROJECT_KEY, projectId);
    else window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
  } catch {
    // Storage can be unavailable; the active project still lives in memory.
  }
}

/** Server timestamps are ISO UTC; the UI's date helpers expect local wall time. */
export function toLocalDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function blankSettings(): Settings {
  return {
    workspace: {
      defaultSprintDays: 14,
      planningOpensDay: "Sunday",
      planDueDay: "Monday",
      timezone: "Asia/Kuala_Lumpur",
    },
    notificationRules: [],
    xpRules: [],
  };
}

function blankData(): AppData {
  return {
    demoNow: "1970-01-01T00:00:00",
    currentUserId: "",
    teams: [],
    activeTeamId: null,
    projects: [],
    users: [],
    teamMembers: [],
    sprints: [],
    responsibilities: [],
    sprintIntents: [],
    plans: [],
    commitments: [],
    tasks: [],
    taskUpdates: [],
    blockers: [],
    approvals: [],
    reviews: [],
    notifications: [],
    achievements: [],
    userAchievements: [],
    teamAchievements: [],
    timelinePhases: [],
    timelineEmails: [],
    xpTransactions: [],
    streaks: [],
    retrospectives: [],
    activity: [],
    settings: blankSettings(),
  };
}

// ---------------------------------------------------------------------------
// Store contract
// ---------------------------------------------------------------------------

export interface AppStore extends AppData {
  hydrated: boolean;
  serverReachable: boolean;
  setHydrated: (value: boolean) => void;
  /** Replaces local data with a fresh /api/bootstrap snapshot. */
  hydrateFromServer: (snapshot: ServerSnapshot) => void;
  /** Refetches the snapshot for the active team (called after every mutation). */
  refresh: () => Promise<void>;
  /** Ends the local session and the Elysiaa SSO session, then returns to /login. */
  signOut: () => Promise<void>;
  setActiveTeam: (teamId: string) => void;
  /** Active project whose board the Board page shows. */
  activeProjectId: string | null;
  setActiveProject: (projectId: string) => void;

  markNotificationRead: (id: string) => Promise<ActionResult>;
  markAllNotificationsRead: () => Promise<ActionResult>;

  addTask: (input: AddTaskInput) => Promise<ActionResultWithId>;
  updateTask: (
    taskId: string,
    patch: Partial<
      Pick<
        import("@/lib/types").Task,
        | "title"
        | "description"
        | "priority"
        | "assigneeId"
        | "responsibilityId"
        | "objectiveId"
        | "dueDate"
        | "labels"
      >
    >,
  ) => Promise<ActionResult>;
  moveTask: (taskId: string, status: TaskStatus) => Promise<ActionResult>;
  addTaskComment: (taskId: string, message: string) => Promise<ActionResult>;
  addSubtask: (taskId: string, title: string) => Promise<ActionResult>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<ActionResult>;
  addTaskLink: (taskId: string, label: string, url: string) => Promise<ActionResult>;
  removeTaskLink: (taskId: string, linkId: string) => Promise<ActionResult>;

  reportBlocker: (input: BlockerInput) => Promise<ActionResult>;
  resolveBlocker: (blockerId: string, note: string) => Promise<ActionResult>;

  updateWeeklyFocus: (input: {
    sprintId: string;
    weekStart: string;
    weekEnd: string;
    focus: string;
  }) => Promise<ActionResult>;
  addCommitment: (input: AddCommitmentInput) => Promise<ActionResultWithId>;
  updateCommitment: (commitmentId: string, patch: CommitmentPatch) => Promise<ActionResult>;
  deleteCommitment: (commitmentId: string) => Promise<ActionResult>;
  submitWeeklyPlan: (planId: string) => Promise<ActionResult>;
  reviewWeeklyPlan: (
    planId: string,
    decision: "approved" | "changes_requested",
    comment: string,
  ) => Promise<ActionResult>;
  saveWeeklyReview: (input: WeeklyReviewInput, submit: boolean) => Promise<ActionResult>;
  saveSprintIntent: (input: SprintIntentInput) => Promise<ActionResult>;

  createApproval: (input: ApprovalInput) => Promise<ActionResultWithId>;
  decideApproval: (
    approvalId: string,
    decision: "approved" | "rejected" | "changes_requested",
    comment: string,
  ) => Promise<ActionResult>;

  createSprint: (input: CreateSprintInput) => Promise<ActionResultWithId>;
  startRetrospective: (input: StartRetroInput) => Promise<ActionResultWithId>;
  createTimelinePhase: (input: TimelinePhaseInput) => Promise<ActionResultWithId>;
  updateTimelinePhase: (phaseId: string, patch: TimelinePhasePatch) => Promise<ActionResult>;
  deleteTimelinePhase: (phaseId: string) => Promise<ActionResult>;
  sendTimelinePhaseEmail: (phaseId: string) => Promise<ActionResult>;

  updateProfile: (patch: { name: string; title: string }) => Promise<ActionResult>;
  updateNotificationPrefs: (patch: {
    inApp?: boolean;
    emailDigest?: boolean;
  }) => Promise<ActionResult>;
  updateNotificationRule: (
    ruleId: string,
    patch: { day?: string; time?: string; enabled?: boolean },
  ) => Promise<ActionResult>;
  updateXpRule: (ruleId: XpRuleId, patch: { xp?: number; enabled?: boolean }) => Promise<ActionResult>;
  updateWorkspaceSettings: (
    patch: Partial<AppData["settings"]["workspace"]>,
  ) => Promise<ActionResult>;
  createTeam: (input: { name: string; description: string }) => Promise<ActionResultWithId>;
  updateTeam: (patch: { name: string; description: string }) => Promise<ActionResult>;
  createProject: (input: { name: string; description: string }) => Promise<ActionResultWithId>;
  updateProject: (
    projectId: string,
    patch: { name: string; description: string },
  ) => Promise<ActionResult>;
  deleteProject: (projectId: string) => Promise<ActionResult>;
  updateMemberRole: (userId: string, role: Role) => Promise<ActionResult>;
  inviteMember: (input: InviteMemberInput) => Promise<ActionResultWithId>;
}

// ---------------------------------------------------------------------------
// Mutation helper: one request, then refetch the snapshot for the active team
// ---------------------------------------------------------------------------

type MutationMethod = "POST" | "PATCH" | "PUT" | "DELETE";

async function mutate<T extends ActionResult>(
  path: string,
  method: MutationMethod,
  body?: unknown,
  onOk?: (result: T) => void,
): Promise<T> {
  const result = await apiAction<T>(path, { method, body });
  if (result.ok) {
    onOk?.(result);
    await useAppStore.getState().refresh();
  }
  return result;
}

const teamPath = (suffix: string, teamId: string | null) => `/api/teams/${teamId ?? ""}${suffix}`;

export const useAppStore = create<AppStore>()((set, get) => ({
  ...blankData(),
  hydrated: false,
  serverReachable: false,
  activeProjectId: null,

  setHydrated: (value) => set({ hydrated: value }),

  hydrateFromServer: (snapshot) => {
    const { now, ...data } = snapshot;
    const accessible = new Set(data.teams.map((team) => team.id));
    const current = get().activeTeamId;
    const saved = readActiveTeamId();
    const nextActive =
      (current && accessible.has(current) ? current : null) ??
      (saved && accessible.has(saved) ? saved : null) ??
      (data.activeTeamId && accessible.has(data.activeTeamId) ? data.activeTeamId : null);
    if (nextActive) saveActiveTeamId(nextActive);

    // The active project always belongs to the active team; fall back to its
    // first project (server sorts projects oldest first).
    const teamProjects = data.projects.filter((project) => project.teamId === nextActive);
    const currentProject = get().activeProjectId;
    const savedProject = readActiveProjectId();
    const nextProject =
      (currentProject && teamProjects.some((project) => project.id === currentProject)
        ? currentProject
        : null) ??
      (savedProject && teamProjects.some((project) => project.id === savedProject)
        ? savedProject
        : null) ??
      teamProjects[0]?.id ??
      null;
    if (nextProject) saveActiveProjectId(nextProject);
    else saveActiveProjectId(null);

    set({
      ...data,
      activeTeamId: nextActive,
      activeProjectId: nextProject,
      demoNow: toLocalDateTime(now),
      hydrated: true,
      serverReachable: true,
    });
  },

  refresh: async () => {
    const teamId = get().activeTeamId;
    const path = teamId
      ? `/api/bootstrap?teamId=${encodeURIComponent(teamId)}`
      : "/api/bootstrap";
    try {
      const snapshot = await apiFetch<ServerSnapshot>(path);
      get().hydrateFromServer(snapshot);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return; // apiFetch redirects
      set({ serverReachable: false });
    }
  },

  signOut: async () => {
    try {
      const response = await apiFetch<{ logoutUrl: string | null }>("/api/auth/logout", {
        method: "POST",
        redirectOn401: false,
      });
      saveActiveTeamId(null);
      saveActiveProjectId(null);
      // Full-page navigation on purpose: /login or the Elysiaa SSO end-session URL.
      window.location.assign(response.logoutUrl ?? "/login");
    } catch {
      saveActiveTeamId(null);
      saveActiveProjectId(null);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/login");
    }
  },

  setActiveTeam: (teamId) => {
    if (!get().teams.some((team) => team.id === teamId)) return;
    const teamProjects = get().projects.filter((project) => project.teamId === teamId);
    const savedProject = readActiveProjectId();
    const nextProject =
      teamProjects.find((project) => project.id === savedProject) ?? teamProjects[0] ?? null;
    set({ activeTeamId: teamId, activeProjectId: nextProject?.id ?? null });
    saveActiveTeamId(teamId);
    saveActiveProjectId(nextProject?.id ?? null);
  },

  setActiveProject: (projectId) => {
    const project = get().projects.find((item) => item.id === projectId);
    if (!project || project.teamId !== get().activeTeamId) return;
    set({ activeProjectId: projectId });
    saveActiveProjectId(projectId);
  },

  // -------------------------------------------------------------------------
  // Notifications
  // -------------------------------------------------------------------------

  markNotificationRead: (id) => mutate(`/api/notifications/${id}/read`, "POST"),
  markAllNotificationsRead: () => mutate("/api/notifications/read-all", "POST"),

  // -------------------------------------------------------------------------
  // Tasks
  // -------------------------------------------------------------------------

  addTask: (input) =>
    mutate<ActionResultWithId>("/api/tasks", "POST", {
      ...input,
      teamId: input.sprintId ? undefined : (get().activeTeamId ?? undefined),
    }),

  updateTask: (taskId, patch) => mutate(`/api/tasks/${taskId}`, "PATCH", patch),
  moveTask: (taskId, status) => mutate(`/api/tasks/${taskId}/move`, "POST", { status }),
  addTaskComment: (taskId, message) =>
    mutate(`/api/tasks/${taskId}/comments`, "POST", { message }),
  addSubtask: (taskId, title) => mutate(`/api/tasks/${taskId}/subtasks`, "POST", { title }),
  // An empty patch toggles the subtask server-side, like the old store action.
  toggleSubtask: (taskId, subtaskId) =>
    mutate(`/api/tasks/${taskId}/subtasks/${subtaskId}`, "PATCH", {}),
  addTaskLink: (taskId, label, url) =>
    mutate(`/api/tasks/${taskId}/links`, "POST", { label, url }),
  removeTaskLink: (taskId, linkId) =>
    mutate(`/api/tasks/${taskId}/links/${linkId}`, "DELETE"),

  // -------------------------------------------------------------------------
  // Blockers
  // -------------------------------------------------------------------------

  reportBlocker: (input) => mutate("/api/blockers", "POST", input),
  resolveBlocker: (blockerId, note) =>
    mutate(`/api/blockers/${blockerId}/resolve`, "POST", { note }),

  // -------------------------------------------------------------------------
  // Planning
  // -------------------------------------------------------------------------

  updateWeeklyFocus: (input) => mutate("/api/planning/focus", "PUT", input),
  addCommitment: (input) =>
    mutate<ActionResultWithId>("/api/planning/commitments", "POST", input),
  updateCommitment: (commitmentId, patch) =>
    mutate(`/api/planning/commitments/${commitmentId}`, "PATCH", patch),
  deleteCommitment: (commitmentId) =>
    mutate(`/api/planning/commitments/${commitmentId}`, "DELETE"),
  submitWeeklyPlan: (planId) => mutate(`/api/planning/plans/${planId}/submit`, "POST"),
  reviewWeeklyPlan: (planId, decision, comment) =>
    mutate(`/api/planning/plans/${planId}/review`, "POST", { decision, comment }),
  saveWeeklyReview: (input, submit) =>
    mutate(`/api/planning/plans/${input.planId}/reflection`, "PUT", { ...input, submit }),
  saveSprintIntent: (input) =>
    mutate(`/api/sprints/${input.sprintId}/intent`, "PUT", {
      summary: input.summary,
      milestones: input.milestones,
    }),

  // -------------------------------------------------------------------------
  // Approvals, sprints, retrospectives
  // -------------------------------------------------------------------------

  createApproval: (input) => mutate<ActionResultWithId>("/api/approvals", "POST", input),
  decideApproval: (approvalId, decision, comment) =>
    mutate(`/api/approvals/${approvalId}/decide`, "POST", { decision, comment }),

  createSprint: (input) => {
    const projectId = get().activeProjectId;
    if (!projectId) {
      return Promise.resolve({
        ok: false,
        message: "Create a project first.",
      } satisfies ActionResultWithId);
    }
    return mutate<ActionResultWithId>(`/api/projects/${projectId}/sprints`, "POST", input);
  },

  startRetrospective: (input) =>
    mutate<ActionResultWithId>(`/api/sprints/${input.sprintId}/retrospectives`, "POST", {
      summary: input.summary,
      whatWorked: input.whatWorked,
      whatDidnt: input.whatDidnt,
      experiments: input.experiments,
    }),

  // -------------------------------------------------------------------------
  // Timeline
  // -------------------------------------------------------------------------

  createTimelinePhase: (input) => {
    const teamId = get().activeTeamId;
    if (!teamId) {
      return Promise.resolve({
        ok: false,
        message: "Create or select a team before adding a timeline phase.",
      } satisfies ActionResultWithId);
    }
    return mutate<ActionResultWithId>(teamPath("/timeline-phases", teamId), "POST", input);
  },

  updateTimelinePhase: (phaseId, patch) =>
    mutate(`/api/timeline-phases/${phaseId}`, "PATCH", patch),
  deleteTimelinePhase: (phaseId) => mutate(`/api/timeline-phases/${phaseId}`, "DELETE"),
  sendTimelinePhaseEmail: (phaseId) =>
    mutate(`/api/timeline-phases/${phaseId}/email`, "POST"),

  // -------------------------------------------------------------------------
  // Profile and settings
  // -------------------------------------------------------------------------

  updateProfile: (patch) => mutate("/api/auth/me", "PATCH", patch),
  updateNotificationPrefs: (patch) => mutate("/api/auth/me/notifications", "PATCH", patch),
  updateNotificationRule: (ruleId, patch) =>
    mutate(`/api/settings/notification-rules/${ruleId}`, "PATCH", patch),
  updateXpRule: (ruleId, patch) => mutate(`/api/settings/xp-rules/${ruleId}`, "PATCH", patch),
  updateWorkspaceSettings: (patch) => mutate("/api/settings/workspace", "PATCH", patch),

  // -------------------------------------------------------------------------
  // Teams and people
  // -------------------------------------------------------------------------

  createTeam: (input) =>
    mutate<ActionResultWithId>(
      "/api/teams",
      "POST",
      input,
      (result) => {
        // A newly created team becomes the active one, like the old store did.
        // Its first project ("General") is picked up by the refresh below.
        if (result.id) {
          set({ activeTeamId: result.id, activeProjectId: null });
          saveActiveTeamId(result.id);
          saveActiveProjectId(null);
        }
      },
    ),

  updateTeam: (patch) => {
    const teamId = get().activeTeamId;
    if (!teamId) {
      return Promise.resolve({ ok: false, message: "Create a team before updating it." });
    }
    return mutate(`/api/teams/${teamId}`, "PATCH", patch);
  },

  createProject: (input) => {
    const teamId = get().activeTeamId;
    if (!teamId) {
      return Promise.resolve({
        ok: false,
        message: "Create a team first.",
      } satisfies ActionResultWithId);
    }
    return mutate<ActionResultWithId>(
      `/api/teams/${teamId}/projects`,
      "POST",
      input,
      (result) => {
        // A newly created project becomes the active board.
        if (result.id) {
          set({ activeProjectId: result.id });
          saveActiveProjectId(result.id);
        }
      },
    );
  },

  updateProject: (projectId, patch) =>
    mutate(`/api/projects/${projectId}`, "PATCH", patch),

  deleteProject: (projectId) => mutate(`/api/projects/${projectId}`, "DELETE"),

  updateMemberRole: (userId, role) =>
    mutate(`/api/users/${userId}/role`, "PATCH", {
      role,
      teamId: get().activeTeamId ?? undefined,
    }),

  inviteMember: (input) => {
    const teamId = get().activeTeamId;
    if (!teamId) {
      return Promise.resolve({
        ok: false,
        message: "Create a team before inviting members.",
      } satisfies ActionResultWithId);
    }
    return mutate<ActionResultWithId>(`/api/teams/${teamId}/members`, "POST", input);
  },
}));
