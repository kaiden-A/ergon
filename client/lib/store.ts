import { produce, type Draft } from "immer";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  addDaysISO,
  addMinutesISO,
  dateOnly,
  dayDiff,
  fmtDate,
} from "@/lib/format";
import { canMoveTask, getActiveSprint, getSprintWeeks } from "@/lib/domain";
import type { SprintWeek } from "@/lib/domain";
import { can, isDeveloperRole } from "@/lib/permissions";
import { createEmptyData } from "@/lib/initial-data";
import type {
  ActionResult,
  ActivityKind,
  AppData,
  ApprovalKind,
  ApprovalStatus,
  AvatarTone,
  Commitment,
  NotificationKind,
  Priority,
  ReviewOutcome,
  Role,
  SprintIntent,
  SprintMilestone,
  Task,
  TaskStatus,
  TaskUpdateKind,
  TimelinePhase,
  User,
  XpAward,
  XpRuleId,
} from "@/lib/types";
import { newId, safeUrl } from "@/lib/utils";

type StoreDraft = Draft<AppStore>;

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

export interface AppStore extends AppData {
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  setCurrentUser: (userId: string) => void;
  setActiveTeam: (teamId: string) => void;
  resetDemo: () => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  addTask: (input: AddTaskInput) => ActionResultWithId;
  updateTask: (
    taskId: string,
    patch: Partial<
      Pick<
        Task,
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
  ) => ActionResult;
  moveTask: (taskId: string, status: TaskStatus) => ActionResult;
  addTaskComment: (taskId: string, message: string) => ActionResult;
  addSubtask: (taskId: string, title: string) => ActionResult;
  toggleSubtask: (taskId: string, subtaskId: string) => ActionResult;
  addTaskLink: (taskId: string, label: string, url: string) => ActionResult;
  removeTaskLink: (taskId: string, linkId: string) => ActionResult;

  reportBlocker: (input: BlockerInput) => ActionResult;
  resolveBlocker: (blockerId: string, note: string) => ActionResult;

  updateWeeklyFocus: (input: {
    sprintId: string;
    weekStart: string;
    weekEnd: string;
    focus: string;
  }) => ActionResult;
  addCommitment: (input: AddCommitmentInput) => ActionResultWithId;
  updateCommitment: (commitmentId: string, patch: CommitmentPatch) => ActionResult;
  deleteCommitment: (commitmentId: string) => ActionResult;
  submitWeeklyPlan: (planId: string) => ActionResult;
  reviewWeeklyPlan: (
    planId: string,
    decision: "approved" | "changes_requested",
    comment: string,
  ) => ActionResult;
  saveWeeklyReview: (input: WeeklyReviewInput, submit: boolean) => ActionResult;
  saveSprintIntent: (input: SprintIntentInput) => ActionResult;

  createApproval: (input: ApprovalInput) => ActionResultWithId;
  decideApproval: (
    approvalId: string,
    decision: "approved" | "rejected" | "changes_requested",
    comment: string,
  ) => ActionResult;

  createSprint: (input: CreateSprintInput) => ActionResultWithId;
  startRetrospective: (input: StartRetroInput) => ActionResultWithId;
  createTimelinePhase: (input: TimelinePhaseInput) => ActionResultWithId;
  updateTimelinePhase: (phaseId: string, patch: TimelinePhasePatch) => ActionResult;
  deleteTimelinePhase: (phaseId: string) => ActionResult;
  sendTimelinePhaseEmail: (phaseId: string) => ActionResult;

  updateProfile: (patch: { name: string; title: string }) => ActionResult;
  updateNotificationPrefs: (patch: {
    inApp?: boolean;
    emailDigest?: boolean;
  }) => ActionResult;
  updateNotificationRule: (
    ruleId: string,
    patch: { day?: string; time?: string; enabled?: boolean },
  ) => ActionResult;
  updateXpRule: (ruleId: XpRuleId, patch: { xp?: number; enabled?: boolean }) => ActionResult;
  updateWorkspaceSettings: (patch: Partial<AppData["settings"]["workspace"]>) => ActionResult;
  createTeam: (input: { name: string; description: string }) => ActionResultWithId;
  updateTeam: (patch: { name: string; description: string }) => ActionResult;
  updateMemberRole: (userId: string, role: Role) => ActionResult;
  inviteMember: (input: InviteMemberInput) => ActionResultWithId;
  updateThemePreview?: never;
}

// ---------------------------------------------------------------------------
// Small internals
// ---------------------------------------------------------------------------

function currentUser(draft: StoreDraft): User {
  return (
    draft.users.find((user) => user.id === draft.currentUserId) ??
    draft.users[0]
  );
}

function tick(draft: StoreDraft): string {
  draft.demoNow = addMinutesISO(draft.demoNow, 1);
  return draft.demoNow;
}

function addActivity(
  draft: StoreDraft,
  input: {
    actorId: string;
    kind: ActivityKind;
    text: string;
    href?: string;
    at: string;
  },
) {
  draft.activity.unshift({
    id: newId("act"),
    teamId: draft.activeTeamId ?? undefined,
    at: input.at,
    actorId: input.actorId,
    kind: input.kind,
    text: input.text,
    href: input.href,
  });
  if (draft.activity.length > 80) draft.activity.length = 80;
}

function addNotification(
  draft: StoreDraft,
  input: {
    userId: string;
    kind: NotificationKind;
    title: string;
    body: string;
    href: string;
    at: string;
  },
) {
  const recipient = draft.users.find((user) => user.id === input.userId);
  if (recipient && !recipient.notificationPrefs.inApp) return;
  draft.notifications.push({
    id: newId("ntf"),
    userId: input.userId,
    kind: input.kind,
    title: input.title,
    body: input.body,
    href: input.href,
    createdAt: input.at,
  });
  if (draft.notifications.length > 200) {
    draft.notifications.splice(0, draft.notifications.length - 200);
  }
}

function addTaskUpdate(
  draft: StoreDraft,
  input: {
    taskId: string;
    userId: string;
    at: string;
    kind: TaskUpdateKind;
    message: string;
  },
) {
  draft.taskUpdates.unshift({
    id: newId("upd"),
    ...input,
  });
}

function getWeekForPlan(draft: StoreDraft, sprintId: string, weekStart: string): SprintWeek | undefined {
  const sprint = draft.sprints.find((item) => item.id === sprintId);
  return getSprintWeeks(sprint).find((week) => week.weekStart === weekStart);
}

function planWeekLabel(draft: StoreDraft, plan: { sprintId: string; weekStart: string }): string {
  return getWeekForPlan(draft, plan.sprintId, plan.weekStart)?.label ?? "weekly";
}

function nextTaskKey(tasks: { key: string }[]): string {
  let max = 100;
  for (const task of tasks) {
    const match = /^ERG-(\d+)$/.exec(task.key);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `ERG-${max + 1}`;
}

function ruleValue(draft: StoreDraft, ruleId: XpRuleId): { xp: number; enabled: boolean } {
  const rule = draft.settings.xpRules.find((item) => item.id === ruleId);
  return { xp: rule?.xp ?? 0, enabled: rule?.enabled ?? false };
}

function awardXp(draft: StoreDraft, award: XpAward, at: string): number {
  const rule = ruleValue(draft, award.ruleId);
  if (!rule.enabled || rule.xp <= 0) return 0;
  if (draft.xpTransactions.some((tx) => tx.idempotencyKey === award.idempotencyKey)) {
    return 0;
  }
  draft.xpTransactions.push({
    id: newId("xp"),
    teamId: draft.activeTeamId ?? "",
    userId: award.userId,
    ruleId: award.ruleId,
    amount: rule.xp,
    reason: award.reason,
    sourceId: award.sourceId,
    idempotencyKey: award.idempotencyKey,
    createdAt: at,
  });
  return rule.xp;
}

function hasAchievement(
  draft: StoreDraft,
  userId: string,
  achievementId: string,
  teamId: string,
): boolean {
  return draft.userAchievements.some(
    (item) =>
      item.userId === userId &&
      item.achievementId === achievementId &&
      item.teamId === teamId,
  );
}

function accessibleTeamIdsFor(draft: StoreDraft, userId: string): string[] {
  const user = draft.users.find((item) => item.id === userId);
  if (!user) return [];
  if (user.role === "lead") return draft.teams.map((team) => team.id);
  return draft.teams
    .filter((team) =>
      draft.teamMembers.some(
        (member) => member.teamId === team.id && member.userId === userId,
      ),
    )
    .map((team) => team.id);
}

function deliverTimelinePhaseEmail(
  draft: StoreDraft,
  phase: TimelinePhase,
  actor: User,
  at: string,
): number {
  const team = draft.teams.find((item) => item.id === phase.teamId);
  const recipientIds = [
    ...new Set(
      draft.teamMembers
        .filter((member) => member.teamId === phase.teamId)
        .map((member) => member.userId),
    ),
  ];
  const dateLabel = `${fmtDate(phase.startDate, "d MMM")} – ${fmtDate(phase.endDate, "d MMM yyyy")}`;
  const subject = `${phase.title} · ${team?.name ?? "Team"} timeline`;
  const body = `${phase.title} runs ${dateLabel}. ${phase.description || "Open the timeline to see where the team is now."}`;
  draft.timelineEmails.unshift({
    id: newId("tmail"),
    teamId: phase.teamId,
    phaseId: phase.id,
    phaseTitle: phase.title,
    subject,
    body,
    sentAt: at,
    sentBy: actor.id,
    recipientIds,
  });
  for (const userId of recipientIds) {
    addNotification(draft, {
      userId,
      kind: "system",
      title: `Timeline update · ${phase.title}`,
      body: `${dateLabel}. ${phase.description || "Open the timeline to see where the team is now."}`,
      href: "/timeline",
      at,
    });
  }
  addActivity(draft, {
    actorId: actor.id,
    kind: "people",
    text: `shared the ${phase.title} phase with the team`,
    href: "/timeline",
    at,
  });
  return recipientIds.length;
}

function getOrCreateStreak(draft: StoreDraft, userId: string, teamId = draft.activeTeamId ?? "") {
  let streak = draft.streaks.find(
    (item) => item.userId === userId && item.teamId === teamId,
  );
  if (!streak) {
    streak = {
      teamId,
      userId,
      planningCount: 0,
      reviewCount: 0,
      bestPlanning: 0,
      bestReview: 0,
    };
    draft.streaks.push(streak);
  }
  return streak;
}

/** Evaluates the achievement rules from current state and unlocks anything newly earned. */
function evaluateAchievements(
  draft: StoreDraft,
  userId: string,
  at: string,
): string[] {
  const unlocked: string[] = [];
  const teamId = draft.activeTeamId ?? "";
  const teamSprintIds = new Set(
    draft.sprints.filter((sprint) => sprint.teamId === teamId).map((sprint) => sprint.id),
  );
  const streak = draft.streaks.find(
    (item) => item.userId === userId && item.teamId === teamId,
  );
  const txForUser = draft.xpTransactions.filter(
    (tx) => tx.userId === userId && tx.teamId === teamId,
  );
  const teamTasks = draft.tasks.filter((task) => teamSprintIds.has(task.sprintId));
  const conditions: Record<string, boolean> = {
    ach_first_commit:
      teamTasks.some((task) => task.assigneeId === userId && task.status === "done") ||
      txForUser.some((tx) => tx.ruleId === "task_completed"),
    ach_consistent: (streak?.planningCount ?? 0) >= 3,
    ach_sprint_finisher: txForUser.some((tx) => tx.ruleId === "sprint_finished"),
    ach_problem_solver: draft.blockers.some(
      (blocker) =>
        teamSprintIds.has(blocker.sprintId) &&
        blocker.status === "resolved" &&
        blocker.resolvedBy === userId,
    ),
    ach_self_starter:
      teamTasks.some(
        (task) => task.assigneeId === userId && task.selfInitiated && task.status === "done",
      ) || txForUser.some((tx) => tx.ruleId === "self_initiated"),
    ach_team_player:
      txForUser.some((tx) => tx.ruleId === "objective_shipped") ||
      teamTasks.some((task) => {
        if (task.assigneeId !== userId || !task.objectiveId) return false;
        const sprint = draft.sprints.find((item) => item.id === task.sprintId);
        const objective = sprint?.objectives.find((item) => item.id === task.objectiveId);
        if (!sprint || !objective) return false;
        const related = teamTasks.filter(
          (item) => item.sprintId === sprint.id && item.objectiveId === objective.id,
        );
        if (related.length === 0) return (objective.baselineProgress ?? 0) >= 100;
        const weights: Record<TaskStatus, number> = {
          backlog: 0,
          todo: 10,
          in_progress: 50,
          in_review: 80,
          done: 100,
        };
        const avg =
          related.reduce((sum, item) => sum + weights[item.status], 0) / related.length;
        return avg >= 100;
      }),
  };

  for (const achievement of draft.achievements) {
    if (!conditions[achievement.id]) continue;
    if (hasAchievement(draft, userId, achievement.id, teamId)) continue;
    draft.userAchievements.push({
      id: newId("ua"),
      teamId,
      userId,
      achievementId: achievement.id,
      earnedAt: at,
    });
    addNotification(draft, {
      userId,
      kind: "achievement",
      title: `Badge earned: ${achievement.title}`,
      body: achievement.description,
      href: "/achievements",
      at,
    });
    addActivity(draft, {
      actorId: userId,
      kind: "achievement",
      text: `earned the ${achievement.title} badge`,
      href: "/achievements",
      at,
    });
    unlocked.push(achievement.title);
  }
  return unlocked;
}

function getOrCreatePlan(
  draft: StoreDraft,
  userId: string,
  sprintId: string,
  weekStart: string,
  weekEnd: string,
) {
  let plan = draft.plans.find(
    (item) =>
      item.userId === userId &&
      item.sprintId === sprintId &&
      item.weekStart === weekStart,
  );
  if (!plan) {
    plan = {
      id: newId("plan"),
      sprintId,
      userId,
      weekStart,
      weekEnd,
      status: "draft",
      weeklyFocus: "",
    };
    draft.plans.push(plan);
  }
  if (plan.status === "not_started") plan.status = "draft";
  return plan;
}

function isPlanEditable(status: string): boolean {
  return status === "draft" || status === "not_started" || status === "changes_requested";
}

function nextWeekStreak(
  currentCount: number,
  lastWeekStart: string | undefined,
  weekStart: string,
): { count: number; lastWeekStart: string } {
  if (lastWeekStart === weekStart) {
    return { count: Math.max(1, currentCount), lastWeekStart };
  }
  if (lastWeekStart && dayDiff(weekStart, lastWeekStart) === 7) {
    return { count: currentCount + 1, lastWeekStart: weekStart };
  }
  return { count: 1, lastWeekStart: weekStart };
}

function dueDateForPlan(weekStart: string, dueDay: string): string {
  const offsets: Record<string, number> = {
    Monday: 0,
    Tuesday: 1,
    Wednesday: 2,
    Thursday: 3,
    Friday: 4,
    Saturday: 5,
    Sunday: 6,
  };
  return addDaysISO(weekStart, offsets[dueDay] ?? 0);
}

function supervisorIds(draft: StoreDraft): string[] {
  const teamId = draft.activeTeamId;
  if (!teamId) return [];
  const memberIds = new Set(
    draft.teamMembers
      .filter((member) => member.teamId === teamId)
      .map((member) => member.userId),
  );
  return draft.users
    .filter((user) => user.role === "supervisor" && memberIds.has(user.id))
    .map((user) => user.id);
}

function reviewerIds(draft: StoreDraft, excludeUserId?: string): string[] {
  return [...new Set([...supervisorIds(draft), ...leadDeveloperIds(draft)])].filter(
    (id) => id !== excludeUserId,
  );
}

function leadDeveloperIds(draft: StoreDraft): string[] {
  const teamId = draft.activeTeamId;
  if (!teamId) return [];
  const memberIds = new Set(
    draft.teamMembers
      .filter((member) => member.teamId === teamId)
      .map((member) => member.userId),
  );
  return draft.users
    .filter((user) => user.role === "lead" && memberIds.has(user.id))
    .map((user) => user.id);
}

const AVATAR_CYCLE: AvatarTone[] = ["sky", "violet", "rose", "amber", "mint", "coral"];
const GOAL_CYCLE = ["mint", "sky", "violet", "amber", "coral"] as const;
const ROLE_LABEL: Record<Role, string> = {
  developer: "Developer",
  supervisor: "Supervisor",
  lead: "Lead Developer",
};

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

const initialData = createEmptyData();

export const useAppStore = create<AppStore>()(
  persist(
    (set) => ({
      ...initialData,
      hydrated: false,

      setHydrated: (value) => set({ hydrated: value }),

      setCurrentUser: (userId) => {
        set(
          produce((draft: StoreDraft) => {
            if (!draft.users.some((user) => user.id === userId)) return;
            draft.currentUserId = userId;
            const allowed = accessibleTeamIdsFor(draft, userId);
            if (!draft.activeTeamId || !allowed.includes(draft.activeTeamId)) {
              draft.activeTeamId = allowed[0] ?? null;
            }
          }),
        );
      },

      setActiveTeam: (teamId) => {
        set(
          produce((draft: StoreDraft) => {
            const allowed = accessibleTeamIdsFor(draft, draft.currentUserId);
            if (allowed.includes(teamId)) {
              draft.activeTeamId = teamId;
            }
          }),
        );
      },

      resetDemo: () => {
        set(createEmptyData());
      },

      markNotificationRead: (id) => {
        set(
          produce((draft: StoreDraft) => {
            const notification = draft.notifications.find((item) => item.id === id);
            if (notification && !notification.readAt) {
              notification.readAt = draft.demoNow;
            }
          }),
        );
      },

      markAllNotificationsRead: () => {
        set(
          produce((draft: StoreDraft) => {
            for (const notification of draft.notifications) {
              if (notification.userId === draft.currentUserId && !notification.readAt) {
                notification.readAt = draft.demoNow;
              }
            }
          }),
        );
      },

      // ---------------------------------------------------------------------
      // Tasks
      // ---------------------------------------------------------------------

      addTask: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const sprint =
              draft.sprints.find((item) => item.id === (input.sprintId ?? getActiveSprint(draft)?.id));
            if (!sprint) {
              result = { ok: false, message: "No sprint is available for this task." };
              return;
            }
            if (sprint.status !== "active") {
              result = { ok: false, message: "Tasks can only be added to the active sprint." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            const title = input.title.trim();
            if (!title) {
              result = { ok: false, message: "Give the task a clear title." };
              return;
            }
            const at = tick(draft);
            const id = newId("tsk");
            const key = nextTaskKey(draft.tasks);
            const responsibility = input.responsibilityId
              ? draft.responsibilities.find((item) => item.id === input.responsibilityId)
              : undefined;
            const task: Task = {
              id,
              key,
              title,
              description: input.description?.trim() ?? "",
              status: input.status === "done" ? "in_review" : input.status,
              priority: input.priority,
              assigneeId: input.assigneeId || undefined,
              reporterId: actor.id,
              sprintId: sprint.id,
              responsibilityId: responsibility?.id,
              commitmentId: input.commitmentId,
              objectiveId: input.objectiveId || undefined,
              dueDate: input.dueDate || undefined,
              labels: input.labels ?? [],
              links: [],
              subtasks: [],
              selfInitiated: input.selfInitiated ?? false,
              createdAt: at,
              updatedAt: at,
            };
            draft.tasks.push(task);
            addTaskUpdate(draft, {
              taskId: id,
              userId: actor.id,
              at,
              kind: "created",
              message: `Created ${key} in ${sprint.code}.`,
            });
            addActivity(draft, {
              actorId: actor.id,
              kind: "task",
              text: `created ${key} ${title}`,
              href: `/board?task=${id}`,
              at,
            });
            if (task.assigneeId && task.assigneeId !== actor.id) {
              addNotification(draft, {
                userId: task.assigneeId,
                kind: "system",
                title: `${actor.name} added a task to your queue`,
                body: `${key} · ${title}`,
                href: `/board?task=${id}`,
                at,
              });
            }
            result = { ok: true, id, key, message: `${key} added to ${sprint.code}.` };
          }),
        );
        return result;
      },

      updateTask: (taskId, patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === taskId);
            if (!task) {
              result = { ok: false, message: "That task no longer exists." };
              return;
            }
            const sprint = draft.sprints.find((item) => item.id === task.sprintId);
            if (!sprint || sprint.status !== "active") {
              result = { ok: false, message: "Completed sprints are read-only." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            const at = tick(draft);
            const title = patch.title !== undefined ? patch.title.trim() : task.title;
            if (!title) {
              result = { ok: false, message: "A task needs a title." };
              return;
            }
            Object.assign(task, {
              ...patch,
              title,
              description: patch.description !== undefined ? patch.description.trim() : task.description,
              assigneeId:
                patch.assigneeId !== undefined ? patch.assigneeId || undefined : task.assigneeId,
              responsibilityId:
                patch.responsibilityId !== undefined
                  ? patch.responsibilityId || undefined
                  : task.responsibilityId,
              objectiveId:
                patch.objectiveId !== undefined ? patch.objectiveId || undefined : task.objectiveId,
              dueDate: patch.dueDate !== undefined ? patch.dueDate || undefined : task.dueDate,
              updatedAt: at,
            });
            addTaskUpdate(draft, {
              taskId,
              userId: actor.id,
              at,
              kind: "update",
              message: "Updated the task details.",
            });
            result = { ok: true, message: "Task updated." };
          }),
        );
        return result;
      },

      moveTask: (taskId, status) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === taskId);
            if (!task) {
              result = { ok: false, message: "That task no longer exists." };
              return;
            }
            if (task.status === status) {
              result = { ok: true };
              return;
            }
            const sprint = draft.sprints.find((item) => item.id === task.sprintId);
            if (!sprint || sprint.status !== "active") {
              result = { ok: false, message: "Completed sprints are read-only." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            if (!canMoveTask(task, actor)) {
              result = {
                ok: false,
                message: task.assigneeId
                  ? "Only the assignee can move this task to another column."
                  : "Only a lead developer can move an unassigned task.",
              };
              return;
            }
            const at = tick(draft);
            const from = task.status;
            const beforeObjectives = new Map(
              sprint.objectives.map((objective) => [
                objective.id,
                objectiveProgress(draft, sprint.id, objective.id, objective.baselineProgress),
              ]),
            );
            task.status = status;
            task.updatedAt = at;
            addTaskUpdate(draft, {
              taskId,
              userId: actor.id,
              at,
              kind: "moved",
              message: `Moved from ${statusLabel(from)} to ${statusLabel(status)}.`,
            });
            addActivity(draft, {
              actorId: actor.id,
              kind: "task",
              text: `${status === "done" ? "completed" : "moved"} ${task.key} ${task.title}`,
              href: `/board?task=${task.id}`,
              at,
            });

            let xp = 0;
            const unlocked: string[] = [];
            if (status === "done") {
              const earner = task.assigneeId ?? actor.id;
              xp += awardXp(
                draft,
                {
                  ruleId: "task_completed",
                  userId: earner,
                  sourceId: task.id,
                  reason: `Completed ${task.key} ${task.title}`,
                  idempotencyKey: `task-done:${task.id}`,
                },
                at,
              );
              if (task.selfInitiated) {
                xp += awardXp(
                  draft,
                  {
                    ruleId: "self_initiated",
                    userId: earner,
                    sourceId: task.id,
                    reason: `Self-started improvement: ${task.key} ${task.title}`,
                    idempotencyKey: `task-self:${task.id}`,
                  },
                  at,
                );
              }
              for (const objective of sprint.objectives) {
                const before = beforeObjectives.get(objective.id) ?? 0;
                const after = objectiveProgress(draft, sprint.id, objective.id, objective.baselineProgress);
                if (before >= 100 || after < 100) continue;
                const contributors = new Set<string>();
                for (const item of draft.tasks) {
                  if (
                    item.sprintId === sprint.id &&
                    item.objectiveId === objective.id &&
                    item.assigneeId
                  ) {
                    contributors.add(item.assigneeId);
                  }
                }
                for (const userId of contributors) {
                  const amount = awardXp(
                    draft,
                    {
                      ruleId: "objective_shipped",
                      userId,
                      sourceId: objective.id,
                      reason: `Contributed to ${sprint.code} objective: ${objective.title}`,
                      idempotencyKey: `objective-shipped:${objective.id}:${userId}`,
                    },
                    at,
                  );
                  if (amount > 0) xp = amount + xp;
                  unlocked.push(...evaluateAchievements(draft, userId, at));
                }
              }
              unlocked.push(...evaluateAchievements(draft, earner, at));
            }
            unlocked.push(...evaluateAchievements(draft, actor.id, at));
            const uniqueUnlocked = [...new Set(unlocked)];
            result = {
              ok: true,
              xp: xp || undefined,
              unlocked: uniqueUnlocked.length ? uniqueUnlocked : undefined,
              message: xp
                ? `${task.key} moved to ${statusLabel(status)}. +${xp} XP`
                : undefined,
            };
          }),
        );
        return result;
      },

      addTaskComment: (taskId, message) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === taskId);
            const text = message.trim();
            if (!task) {
              result = { ok: false, message: "That task no longer exists." };
              return;
            }
            if (!text) {
              result = { ok: false, message: "Write a short update first." };
              return;
            }
            const at = tick(draft);
            addTaskUpdate(draft, {
              taskId,
              userId: actor.id,
              at,
              kind: "comment",
              message: text,
            });
            task.updatedAt = at;
            result = { ok: true };
          }),
        );
        return result;
      },

      addSubtask: (taskId, title) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === taskId);
            const text = title.trim();
            if (!task) {
              result = { ok: false, message: "That task no longer exists." };
              return;
            }
            if (!text) {
              result = { ok: false, message: "Add a short subtask title." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            const at = tick(draft);
            task.subtasks.push({ id: newId("sub"), title: text, done: false });
            task.updatedAt = at;
            addTaskUpdate(draft, {
              taskId,
              userId: actor.id,
              at,
              kind: "subtask",
              message: `Added subtask: ${text}`,
            });
            result = { ok: true };
          }),
        );
        return result;
      },

      toggleSubtask: (taskId, subtaskId) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === taskId);
            const subtask = task?.subtasks.find((item) => item.id === subtaskId);
            if (!task || !subtask) {
              result = { ok: false, message: "That subtask no longer exists." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            const at = tick(draft);
            subtask.done = !subtask.done;
            task.updatedAt = at;
            addTaskUpdate(draft, {
              taskId,
              userId: actor.id,
              at,
              kind: "subtask",
              message: `${subtask.done ? "Completed" : "Reopened"} subtask: ${subtask.title}`,
            });
            result = { ok: true };
          }),
        );
        return result;
      },

      addTaskLink: (taskId, label, url) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === taskId);
            const cleanUrl = url.trim();
            if (!task) {
              result = { ok: false, message: "That task no longer exists." };
              return;
            }
            if (!cleanUrl) {
              result = { ok: false, message: "Paste a link to attach it." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            const at = tick(draft);
            const finalLabel = label.trim() || "Reference link";
            task.links.push({ id: newId("lnk"), label: finalLabel, url: safeUrl(cleanUrl) });
            task.updatedAt = at;
            addTaskUpdate(draft, {
              taskId,
              userId: actor.id,
              at,
              kind: "link",
              message: `Attached link: ${finalLabel}`,
            });
            result = { ok: true, message: "Link attached." };
          }),
        );
        return result;
      },

      removeTaskLink: (taskId, linkId) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === taskId);
            if (!task) return;
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            const index = task.links.findIndex((link) => link.id === linkId);
            if (index < 0) return;
            const [removed] = task.links.splice(index, 1);
            const at = tick(draft);
            addTaskUpdate(draft, {
              taskId,
              userId: actor.id,
              at,
              kind: "link",
              message: `Removed link: ${removed.label}`,
            });
            result = { ok: true };
          }),
        );
        return result;
      },

      // ---------------------------------------------------------------------
      // Blockers
      // ---------------------------------------------------------------------

      reportBlocker: (input) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const task = draft.tasks.find((item) => item.id === input.taskId);
            if (!task) {
              result = { ok: false, message: "That task no longer exists." };
              return;
            }
            const sprint = draft.sprints.find((item) => item.id === task.sprintId);
            if (!sprint || sprint.status !== "active") {
              result = { ok: false, message: "Completed sprints are read-only." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            if (draft.blockers.some((item) => item.taskId === task.id && item.status === "open")) {
              result = { ok: false, message: "This task already has an open blocker." };
              return;
            }
            if (
              !input.description.trim() ||
              !input.reason.trim() ||
              !input.requiredAssistance.trim()
            ) {
              result = { ok: false, message: "Describe what is stuck and what would unblock it." };
              return;
            }
            const at = tick(draft);
            const id = newId("blk");
            draft.blockers.push({
              id,
              taskId: task.id,
              sprintId: sprint.id,
              reportedBy: actor.id,
              description: input.description.trim(),
              reason: input.reason.trim(),
              requiredAssistance: input.requiredAssistance.trim(),
              relevantPersonId: input.relevantPersonId || undefined,
              relevantTeam: input.relevantTeam.trim() || "Team",
              reportedAt: at,
              status: "open",
            });
            task.updatedAt = at;
            addTaskUpdate(draft, {
              taskId: task.id,
              userId: actor.id,
              at,
              kind: "blocker",
              message: `Reported a blocker: ${input.reason.trim()}`,
            });
            addActivity(draft, {
              actorId: actor.id,
              kind: "blocker",
              text: `reported a blocker on ${task.key}`,
              href: `/board?task=${task.id}`,
              at,
            });
            const preferredLeadIds = leadDeveloperIds(draft).filter((id) => id !== actor.id);
            const fallbackSupervisorIds = supervisorIds(draft).filter((id) => id !== actor.id);
            const usesSupervisorFallback =
              !input.relevantPersonId && preferredLeadIds.length === 0 && fallbackSupervisorIds.length > 0;
            const notifyIds = input.relevantPersonId
              ? [input.relevantPersonId]
              : preferredLeadIds.length > 0
                ? preferredLeadIds
                : fallbackSupervisorIds;
            for (const userId of new Set(notifyIds)) {
              addNotification(draft, {
                userId,
                kind: "blocker",
                title: `${actor.name} reported a blocker on ${task.key}`,
                body: input.requiredAssistance.trim(),
                href: `/board?task=${task.id}`,
                at,
              });
            }
            result = {
              ok: true,
              message: input.relevantPersonId
                ? "Blocker shared. They have been notified."
                : notifyIds.length === 0
                  ? "Blocker shared. No other teammate is available to notify yet."
                  : usesSupervisorFallback
                    ? "Blocker shared. Your supervisor has been notified."
                    : "Blocker shared. Your lead developer has been notified.",
            };
          }),
        );
        return result;
      },

      resolveBlocker: (blockerId, note) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const blocker = draft.blockers.find((item) => item.id === blockerId);
            if (!blocker) {
              result = { ok: false, message: "That blocker no longer exists." };
              return;
            }
            if (blocker.status === "resolved") {
              result = { ok: false, message: "That blocker is already resolved." };
              return;
            }
            if (!can(actor.role, "edit_tasks")) {
              result = { ok: false, message: "Your role has read-only access to the board." };
              return;
            }
            const task = draft.tasks.find((item) => item.id === blocker.taskId);
            const at = tick(draft);
            blocker.status = "resolved";
            blocker.resolvedBy = actor.id;
            blocker.resolvedAt = at;
            blocker.resolutionNote = note.trim() || "Resolved.";
            if (task) {
              task.updatedAt = at;
              addTaskUpdate(draft, {
                taskId: task.id,
                userId: actor.id,
                at,
                kind: "blocker",
                message: `Resolved blocker: ${blocker.resolutionNote}`,
              });
              addActivity(draft, {
                actorId: actor.id,
                kind: "blocker",
                text: `resolved a blocker on ${task.key}`,
                href: `/board?task=${task.id}`,
                at,
              });
            }
            if (blocker.reportedBy !== actor.id) {
              addNotification(draft, {
                userId: blocker.reportedBy,
                kind: "blocker",
                title: `Your blocker on ${task?.key ?? "a task"} was resolved`,
                body: `${actor.name}: “${blocker.resolutionNote}”`,
                href: `/board?task=${blocker.taskId}`,
                at,
              });
            }
            const xp = awardXp(
              draft,
              {
                ruleId: "blocker_resolved",
                userId: actor.id,
                sourceId: blocker.id,
                reason: `Resolved blocker: ${blocker.description}`,
                idempotencyKey: `blocker-resolved:${blocker.id}`,
              },
              at,
            );
            const unlocked = evaluateAchievements(draft, actor.id, at);
            result = {
              ok: true,
              xp: xp || undefined,
              unlocked,
              message: xp
                ? `Blocker resolved. +${xp} XP${unlocked.length ? ` · ${unlocked.join(", ")} unlocked` : ""}`
                : "Blocker resolved.",
            };
          }),
        );
        return result;
      },

      // ---------------------------------------------------------------------
      // Planning
      // ---------------------------------------------------------------------

      updateWeeklyFocus: (input) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "view_planning")) {
              result = { ok: false, message: "Only developers have a weekly plan." };
              return;
            }
            const plan = getOrCreatePlan(
              draft,
              actor.id,
              input.sprintId,
              input.weekStart,
              input.weekEnd,
            );
            if (!isPlanEditable(plan.status)) {
              result = {
                ok: false,
                message: "This plan is locked for review. Raise a scope change for significant additions.",
              };
              return;
            }
            plan.weeklyFocus = input.focus.trim();
            result = { ok: true, message: "Weekly focus saved." };
          }),
        );
        return result;
      },

      addCommitment: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "view_planning")) {
              result = { ok: false, message: "Only developers have a weekly plan." };
              return;
            }
            if (!input.title.trim() || !input.expectedOutcome.trim()) {
              result = { ok: false, message: "A commitment needs a title and an expected outcome." };
              return;
            }
            const at = tick(draft);
            const plan = getOrCreatePlan(
              draft,
              actor.id,
              input.sprintId,
              input.weekStart,
              input.weekEnd,
            );
            if (!isPlanEditable(plan.status)) {
              result = {
                ok: false,
                message: "This plan is locked for review. Raise a scope change to add significant work.",
              };
              return;
            }
            plan.status = "draft";
            const id = newId("cmt");
            const commitment: Commitment = {
              id,
              planId: plan.id,
              sprintId: input.sprintId,
              userId: actor.id,
              responsibilityId: input.responsibilityId || undefined,
              title: input.title.trim(),
              description: input.description?.trim() ?? "",
              expectedOutcome: input.expectedOutcome.trim(),
              priority: input.priority,
              effortHours: input.effortHours,
              scheduledDate: input.scheduledDate,
              completed: false,
              createdAt: at,
            };
            draft.commitments.push(commitment);
            result = { ok: true, id, message: "Commitment added." };
          }),
        );
        return result;
      },

      updateCommitment: (commitmentId, patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const commitment = draft.commitments.find((item) => item.id === commitmentId);
            if (!commitment) {
              result = { ok: false, message: "That commitment no longer exists." };
              return;
            }
            if (commitment.userId !== actor.id) {
              result = { ok: false, message: "You can only edit your own commitments." };
              return;
            }
            const plan = draft.plans.find((item) => item.id === commitment.planId);
            if (!plan || !isPlanEditable(plan.status)) {
              result = {
                ok: false,
                message: "This plan is locked for review. Raise a scope change to change approved work.",
              };
              return;
            }
            const title = patch.title !== undefined ? patch.title.trim() : commitment.title;
            const expectedOutcome =
              patch.expectedOutcome !== undefined
                ? patch.expectedOutcome.trim()
                : commitment.expectedOutcome;
            if (!title || !expectedOutcome) {
              result = { ok: false, message: "A commitment needs a title and an expected outcome." };
              return;
            }
            commitment.title = title;
            commitment.expectedOutcome = expectedOutcome;
            if (patch.description !== undefined) commitment.description = patch.description.trim();
            if (patch.priority !== undefined) commitment.priority = patch.priority;
            if (patch.effortHours !== undefined) {
              commitment.effortHours =
                patch.effortHours === null || Number.isNaN(patch.effortHours)
                  ? undefined
                  : patch.effortHours;
            }
            if (patch.responsibilityId !== undefined) {
              commitment.responsibilityId = patch.responsibilityId || undefined;
            }
            if (patch.scheduledDate !== undefined) commitment.scheduledDate = patch.scheduledDate;
            result = { ok: true, message: "Commitment updated." };
          }),
        );
        return result;
      },

      deleteCommitment: (commitmentId) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const index = draft.commitments.findIndex((item) => item.id === commitmentId);
            if (index < 0) {
              result = { ok: false, message: "That commitment no longer exists." };
              return;
            }
            const commitment = draft.commitments[index];
            if (commitment.userId !== actor.id) {
              result = { ok: false, message: "You can only remove your own commitments." };
              return;
            }
            const plan = draft.plans.find((item) => item.id === commitment.planId);
            if (!plan || !isPlanEditable(plan.status)) {
              result = {
                ok: false,
                message: "This plan is locked for review. Raise a scope change instead.",
              };
              return;
            }
            draft.commitments.splice(index, 1);
            for (const task of draft.tasks) {
              if (task.commitmentId === commitmentId) task.commitmentId = undefined;
            }
            result = { ok: true, message: "Commitment removed." };
          }),
        );
        return result;
      },

      submitWeeklyPlan: (planId) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const plan = draft.plans.find((item) => item.id === planId);
            if (!plan) {
              result = { ok: false, message: "Add a commitment before submitting your plan." };
              return;
            }
            if (plan.userId !== actor.id) {
              result = { ok: false, message: "You can only submit your own plan." };
              return;
            }
            if (!can(actor.role, "view_planning")) {
              result = { ok: false, message: "Only developers submit weekly plans." };
              return;
            }
            if (plan.status === "submitted" || plan.status === "approved") {
              result = { ok: false, message: "This plan is already awaiting review or approved." };
              return;
            }
            const commitments = draft.commitments
              .filter((item) => item.planId === plan.id)
              .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
            if (commitments.length === 0) {
              result = { ok: false, message: "Add at least one commitment before submitting." };
              return;
            }
            const incomplete = commitments.find(
              (item) => !item.title.trim() || !item.expectedOutcome.trim(),
            );
            if (incomplete) {
              result = {
                ok: false,
                message: "Every commitment needs a clear expected outcome before submitting.",
              };
              return;
            }
            const previousStatus = plan.status;
            const isResubmission = previousStatus === "changes_requested";
            const at = tick(draft);
            const weekLabel = planWeekLabel(draft, plan);
            plan.status = "submitted";
            plan.submittedAt = at;
            plan.reviewedAt = undefined;
            plan.reviewerId = undefined;
            plan.reviewComment = undefined;

            let xp = 0;
            if (!isResubmission) {
              const streak = getOrCreateStreak(draft, actor.id);
              const next = nextWeekStreak(
                streak.planningCount,
                streak.lastPlanWeekStart,
                plan.weekStart,
              );
              streak.planningCount = next.count;
              streak.lastPlanWeekStart = next.lastWeekStart;
              streak.bestPlanning = Math.max(streak.bestPlanning, streak.planningCount);
              const dueDate = dueDateForPlan(plan.weekStart, draft.settings.workspace.planDueDay);
              const onTime = dateOnly(at) <= dueDate;
              if (onTime) {
                xp += awardXp(
                  draft,
                  {
                    ruleId: "weekly_plan_on_time",
                    userId: actor.id,
                    sourceId: plan.id,
                    reason: `${weekLabel} plan submitted on time`,
                    idempotencyKey: `plan-on-time:${plan.id}`,
                  },
                  at,
                );
              }
            }
            const unlocked = evaluateAchievements(draft, actor.id, at);
            for (const reviewerId of reviewerIds(draft, actor.id)) {
              addNotification(draft, {
                userId: reviewerId,
                kind: "plan_review",
                title: `${actor.name} ${isResubmission ? "resubmitted" : "submitted"} a ${weekLabel} plan`,
                body: `${commitments.length} commitment${commitments.length === 1 ? "" : "s"} · ${isResubmission ? "updated after feedback" : "ready for review"}.`,
                href: `/approvals?tab=plans&id=${plan.id}`,
                at,
              });
            }
            addActivity(draft, {
              actorId: actor.id,
              kind: "plan",
              text: `${isResubmission ? "resubmitted" : "submitted"} ${weekLabel} plan`,
              href: `/approvals?tab=plans&id=${plan.id}`,
              at,
            });
            result = {
              ok: true,
              xp: xp || undefined,
              unlocked,
              message: xp
                ? `${weekLabel} plan submitted. +${xp} XP${unlocked.length ? ` · ${unlocked.join(", ")} unlocked` : ""}`
                : `${weekLabel} plan submitted for review.`,
            };
          }),
        );
        return result;
      },

      reviewWeeklyPlan: (planId, decision, comment) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "review_plans")) {
              result = { ok: false, message: "Only a supervisor or lead developer can review weekly plans." };
              return;
            }
            const plan = draft.plans.find((item) => item.id === planId);
            if (!plan) {
              result = { ok: false, message: "That plan no longer exists." };
              return;
            }
            if (plan.userId === actor.id) {
              result = { ok: false, message: "You cannot review your own weekly plan." };
              return;
            }
            if (plan.status !== "submitted") {
              result = {
                ok: false,
                message: "This plan is not waiting for review right now.",
              };
              return;
            }
            const cleanComment = comment.trim();
            if (decision === "changes_requested" && !cleanComment) {
              result = {
                ok: false,
                message: "Add a specific note so the developer knows what to adjust.",
              };
              return;
            }
            const developer = draft.users.find((user) => user.id === plan.userId);
            const at = tick(draft);
            const weekLabel = planWeekLabel(draft, plan);
            plan.status = decision;
            plan.reviewedAt = at;
            plan.reviewerId = actor.id;
            plan.reviewComment = cleanComment || undefined;
            addActivity(draft, {
              actorId: actor.id,
              kind: "plan",
              text:
                decision === "approved"
                  ? `approved ${developer?.name ?? "the developer"}'s ${weekLabel} plan`
                  : `requested changes on ${developer?.name ?? "the developer"}'s ${weekLabel} plan`,
              href: `/approvals?tab=plans&id=${plan.id}`,
              at,
            });
            if (developer) {
              addNotification(draft, {
                userId: developer.id,
                kind: "plan_review",
                title:
                  decision === "approved"
                    ? `Your ${weekLabel} plan was approved`
                    : `Changes requested on your ${weekLabel} plan`,
                body: cleanComment
                  ? `${actor.name}: “${cleanComment}”`
                  : `${actor.name} approved your plan.`,
                href: `/planning?week=${plan.weekStart}`,
                at,
              });
            }
            result = {
              ok: true,
              message:
                decision === "approved"
                  ? `${developer?.name.split(" ")[0] ?? "Developer"} notified that the plan is approved.`
                  : `${developer?.name.split(" ")[0] ?? "Developer"} notified about the requested changes.`,
            };
          }),
        );
        return result;
      },

      saveWeeklyReview: (input, submit) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const plan = draft.plans.find((item) => item.id === input.planId);
            if (!plan) {
              result = { ok: false, message: "That weekly plan no longer exists." };
              return;
            }
            if (plan.userId !== actor.id) {
              result = { ok: false, message: "You can only reflect on your own week." };
              return;
            }
            if (!can(actor.role, "view_planning")) {
              result = { ok: false, message: "Only developers submit weekly reflections." };
              return;
            }
            const sprint = draft.sprints.find((item) => item.id === plan.sprintId);
            const week = getWeekForPlan(draft, plan.sprintId, plan.weekStart);
            if (!sprint || !week) {
              result = { ok: false, message: "That week is not part of a sprint." };
              return;
            }
            const commitments = draft.commitments
              .filter((item) => item.planId === plan.id)
              .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
            const reviewsByCommitment = new Map(
              input.commitmentReviews.map((review) => [review.commitmentId, review]),
            );
            if (
              commitments.some((commitment) => {
                const review = reviewsByCommitment.get(commitment.id);
                return !review || (review.outcome !== "completed" && !review.note.trim());
              })
            ) {
              result = {
                ok: false,
                message: "Choose an outcome for every commitment and add a short note for anything unfinished.",
              };
              return;
            }
            if (
              submit &&
              (!input.accomplished.trim() || !input.prevented.trim() || !input.improve.trim())
            ) {
              result = { ok: false, message: "Answer all three questions before submitting." };
              return;
            }
            const existing = draft.reviews.find((review) => review.planId === plan.id);
            if (existing?.status === "submitted") {
              result = { ok: false, message: "This reflection is already submitted." };
              return;
            }
            const at = tick(draft);
            const weekLabel = week.label;
            const completeCount = input.commitmentReviews.filter(
              (review) => review.outcome === "completed",
            ).length;

            if (!submit) {
              if (existing) {
                existing.accomplished = input.accomplished.trim();
                existing.prevented = input.prevented.trim();
                existing.improve = input.improve.trim();
                existing.commitmentReviews = input.commitmentReviews.map((review) => ({
                  ...review,
                  note: review.note.trim(),
                  carryForward: review.outcome !== "completed" && review.carryForward,
                }));
                existing.updatedAt = at;
              } else {
                draft.reviews.push({
                  id: newId("rev"),
                  planId: plan.id,
                  sprintId: plan.sprintId,
                  userId: actor.id,
                  weekStart: plan.weekStart,
                  weekEnd: plan.weekEnd,
                  status: "draft",
                  accomplished: input.accomplished.trim(),
                  prevented: input.prevented.trim(),
                  improve: input.improve.trim(),
                  commitmentReviews: input.commitmentReviews.map((review) => ({
                    ...review,
                    note: review.note.trim(),
                    carryForward: review.outcome !== "completed" && review.carryForward,
                  })),
                  updatedAt: at,
                });
              }
              result = { ok: true, message: "Reflection saved as a draft." };
              return;
            }

            // Submit: persist the reflection, apply outcomes, then carry work forward.
            let review = existing;
            if (!review) {
              review = {
                id: newId("rev"),
                planId: plan.id,
                sprintId: plan.sprintId,
                userId: actor.id,
                weekStart: plan.weekStart,
                weekEnd: plan.weekEnd,
                status: "submitted",
                accomplished: input.accomplished.trim(),
                prevented: input.prevented.trim(),
                improve: input.improve.trim(),
                commitmentReviews: [],
                updatedAt: at,
              };
              draft.reviews.push(review);
            }
            review.status = "submitted";
            review.accomplished = input.accomplished.trim();
            review.prevented = input.prevented.trim();
            review.improve = input.improve.trim();
            review.commitmentReviews = input.commitmentReviews.map((item) => ({
              ...item,
              note: item.note.trim(),
              carryForward: item.outcome !== "completed" && item.carryForward,
            }));
            review.submittedAt = at;
            review.updatedAt = at;

            const nextWeek = getSprintWeeks(sprint).find(
              (item) => item.weekStart > plan.weekStart,
            );

            for (const commitment of commitments) {
              const item = reviewsByCommitment.get(commitment.id);
              if (!item) continue;
              commitment.completed = item.outcome === "completed";
              commitment.reviewOutcome = item.outcome;
              commitment.outcomeNote =
                item.outcome === "completed" ? undefined : item.note.trim();
              if (
                item.outcome !== "completed" &&
                item.carryForward &&
                nextWeek &&
                !draft.commitments.some(
                  (entry) =>
                    entry.carriedFromId === commitment.id && entry.sprintId === sprint.id,
                )
              ) {
                const nextPlan = getOrCreatePlan(
                  draft,
                  actor.id,
                  sprint.id,
                  nextWeek.weekStart,
                  nextWeek.weekEnd,
                );
                const proposedDate = addDaysISO(commitment.scheduledDate, 7);
                const scheduledDate =
                  proposedDate < nextWeek.weekStart
                    ? nextWeek.weekStart
                    : proposedDate > nextWeek.weekEnd
                      ? nextWeek.weekEnd
                      : proposedDate;
                draft.commitments.push({
                  id: newId("cmt"),
                  planId: nextPlan.id,
                  sprintId: sprint.id,
                  userId: actor.id,
                  responsibilityId: commitment.responsibilityId,
                  title: commitment.title,
                  description: commitment.description,
                  expectedOutcome: commitment.expectedOutcome,
                  priority: commitment.priority,
                  effortHours: commitment.effortHours,
                  scheduledDate,
                  completed: false,
                  carriedFromId: commitment.id,
                  createdAt: at,
                });
              }
            }

            const streak = getOrCreateStreak(draft, actor.id);
            const next = nextWeekStreak(
              streak.reviewCount,
              streak.lastReviewWeekStart,
              plan.weekStart,
            );
            streak.reviewCount = next.count;
            streak.lastReviewWeekStart = next.lastWeekStart;
            streak.bestReview = Math.max(streak.bestReview, streak.reviewCount);
            const xp = awardXp(
              draft,
              {
                ruleId: "weekly_review",
                userId: actor.id,
                sourceId: plan.id,
                reason: `${weekLabel} reflection completed`,
                idempotencyKey: `weekly-review:${plan.id}`,
              },
              at,
            );
            const unlocked = evaluateAchievements(draft, actor.id, at);
            for (const reviewerId of reviewerIds(draft, actor.id)) {
              addNotification(draft, {
                userId: reviewerId,
                kind: "review",
                title: `${actor.name} submitted a ${weekLabel} reflection`,
                body: `${completeCount} of ${commitments.length} commitments completed. The context is in Team Insights.`,
                href: "/insights",
                at,
              });
            }
            addActivity(draft, {
              actorId: actor.id,
              kind: "review",
              text: `submitted the ${weekLabel} reflection`,
              href: "/insights",
              at,
            });
            result = {
              ok: true,
              xp: xp || undefined,
              unlocked,
              message: xp
                ? `Reflection submitted. +${xp} XP${unlocked.length ? ` · ${unlocked.join(", ")} unlocked` : ""}`
                : "Reflection submitted.",
            };
          }),
        );
        return result;
      },

      saveSprintIntent: (input) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const sprint = draft.sprints.find((item) => item.id === input.sprintId);
            if (!sprint || !can(actor.role, "view_planning")) {
              result = { ok: false, message: "Sprint intentions belong to developers in an active sprint." };
              return;
            }
            const at = tick(draft);
            const milestones: SprintMilestone[] = input.milestones
              .map((milestone) => ({
                id: milestone.id ?? newId("ms"),
                title: milestone.title.trim(),
                weekStart: milestone.weekStart,
                done: milestone.done,
              }))
              .filter((milestone) => milestone.title.length > 0);
            const existing = draft.sprintIntents.find(
              (intent) => intent.userId === actor.id && intent.sprintId === sprint.id,
            );
            if (existing) {
              existing.summary = input.summary.trim();
              existing.milestones = milestones;
              existing.updatedAt = at;
            } else {
              const intent: SprintIntent = {
                id: newId("si"),
                sprintId: sprint.id,
                userId: actor.id,
                summary: input.summary.trim(),
                milestones,
                updatedAt: at,
              };
              draft.sprintIntents.push(intent);
            }
            result = { ok: true, message: "Sprint intention saved." };
          }),
        );
        return result;
      },

      // ---------------------------------------------------------------------
      // Approvals
      // ---------------------------------------------------------------------

      createApproval: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "create_approval_requests")) {
              result = {
                ok: false,
                message: "Approval requests are raised by developers who own the work.",
              };
              return;
            }
            const sprint = draft.sprints.find((item) => item.id === input.sprintId);
            if (!sprint) {
              result = { ok: false, message: "Choose the sprint this request relates to." };
              return;
            }
            if (
              !input.title.trim() ||
              !input.description.trim() ||
              !input.reason.trim() ||
              !input.impact.trim() ||
              !input.effort.trim()
            ) {
              result = { ok: false, message: "Fill in every field so the trade-off is clear." };
              return;
            }
            const at = tick(draft);
            const id = newId("apr");
            draft.approvals.unshift({
              id,
              kind: input.kind,
              title: input.title.trim(),
              description: input.description.trim(),
              reason: input.reason.trim(),
              impact: input.impact.trim(),
              effort: input.effort.trim(),
              sprintId: sprint.id,
              requesterId: actor.id,
              relatedTaskId: input.relatedTaskId || undefined,
              submittedAt: at,
              status: "pending",
              history: [
                {
                  id: newId("aprh"),
                  at,
                  actorId: actor.id,
                  action: "submitted",
                },
              ],
            });
            const task = input.relatedTaskId
              ? draft.tasks.find((item) => item.id === input.relatedTaskId)
              : undefined;
            if (task) {
              task.updatedAt = at;
              addTaskUpdate(draft, {
                taskId: task.id,
                userId: actor.id,
                at,
                kind: "scope",
                message: `Raised an approval request: ${input.title.trim()}`,
              });
            }
            addActivity(draft, {
              actorId: actor.id,
              kind: "approval",
              text: `requested approval: ${input.title.trim()}`,
              href: `/approvals?tab=requests&id=${id}`,
              at,
            });
            for (const reviewerId of reviewerIds(draft, actor.id)) {
              addNotification(draft, {
                userId: reviewerId,
                kind: "approval",
                title: `${actor.name} requested approval: ${input.title.trim()}`,
                body: `${approvalKindLabel(input.kind)} · ${input.effort.trim()}. Review the reason and expected impact.`,
                href: `/approvals?tab=requests&id=${id}`,
                at,
              });
            }
            result = { ok: true, id, message: "Approval request sent to your supervisor." };
          }),
        );
        return result;
      },

      decideApproval: (approvalId, decision, comment) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "decide_approvals")) {
              result = { ok: false, message: "Only a supervisor or lead developer can decide approval requests." };
              return;
            }
            const approval = draft.approvals.find((item) => item.id === approvalId);
            if (!approval) {
              result = { ok: false, message: "That approval request no longer exists." };
              return;
            }
            if (approval.requesterId === actor.id) {
              result = { ok: false, message: "You cannot decide your own approval request." };
              return;
            }
            if (approval.status !== "pending") {
              result = { ok: false, message: "This request has already been decided." };
              return;
            }
            const cleanComment = comment.trim();
            if (decision !== "approved" && !cleanComment) {
              result = {
                ok: false,
                message: "Add a specific note so the developer knows what to do next.",
              };
              return;
            }
            const at = tick(draft);
            const requester = draft.users.find((user) => user.id === approval.requesterId);
            approval.status = decision satisfies ApprovalStatus;
            approval.decidedBy = actor.id;
            approval.decidedAt = at;
            approval.history.push({
              id: newId("aprh"),
              at,
              actorId: actor.id,
              action: decision,
              note: cleanComment || undefined,
            });
            const actionLabel =
              decision === "approved"
                ? "approved"
                : decision === "rejected"
                  ? "rejected"
                  : "requested changes on";
            addActivity(draft, {
              actorId: actor.id,
              kind: "approval",
              text: `${actionLabel} ${requester?.name ?? "the developer"}'s request “${approval.title}”`,
              href: `/approvals?tab=requests&id=${approval.id}`,
              at,
            });
            const task = approval.relatedTaskId
              ? draft.tasks.find((item) => item.id === approval.relatedTaskId)
              : undefined;
            if (task) {
              addTaskUpdate(draft, {
                taskId: task.id,
                userId: actor.id,
                at,
                kind: "scope",
                message: `Approval ${decision.replace("_", " ")}: ${approval.title}`,
              });
            }
            if (requester) {
              const statusWord = decision.replace("_", " ");
              addNotification(draft, {
                userId: requester.id,
                kind: "approval",
                title: `Approval request ${statusWord}: ${approval.title}`,
                body: cleanComment
                  ? `${actor.name}: “${cleanComment}”`
                  : `${actor.name} approved the request.`,
                href: `/approvals?tab=requests&id=${approval.id}`,
                at,
              });
            }
            result = {
              ok: true,
              message:
                decision === "approved"
                  ? "Request approved. The requester has been notified."
                  : decision === "rejected"
                    ? "Request rejected. The requester has the reasoning."
                    : "Changes requested. The requester has been notified.",
            };
          }),
        );
        return result;
      },

      // ---------------------------------------------------------------------
      // Sprints and retrospectives
      // ---------------------------------------------------------------------

      createSprint: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_sprints")) {
              result = { ok: false, message: "Only a lead developer can create a sprint." };
              return;
            }
            const teamId = draft.activeTeamId;
            const team = draft.teams.find((item) => item.id === teamId);
            if (!team || !teamId) {
              result = { ok: false, message: "Create a team first." };
              return;
            }
            const teamMemberIds = new Set(
              draft.teamMembers
                .filter((member) => member.teamId === teamId)
                .map((member) => member.userId),
            );
            const name = input.name.trim();
            const objectives = input.objectives
              .map((objective) => ({
                title: objective.title.trim(),
                description: objective.description.trim(),
              }))
              .filter((objective) => objective.title);
            const assignments = input.assignments.filter(
              (assignment) =>
                assignment.userId &&
                assignment.title.trim() &&
                teamMemberIds.has(assignment.userId),
            );
            if (name.length < 3) {
              result = { ok: false, message: "Give the sprint a descriptive name." };
              return;
            }
            if (!input.startDate || !input.endDate || input.endDate < input.startDate) {
              result = { ok: false, message: "Choose a valid start and end date." };
              return;
            }
            if (objectives.length === 0) {
              result = { ok: false, message: "Add at least one outcome-shaped objective." };
              return;
            }
            if (assignments.length === 0) {
              result = { ok: false, message: "Assign at least one responsibility to a developer." };
              return;
            }
            const at = tick(draft);
            const teamSprints = draft.sprints.filter((sprint) => sprint.teamId === teamId);
            const oldActive = teamSprints.find((sprint) => sprint.status === "active");
            const sprintNumber = teamSprints.length + 1;
            const sprintId = newId("spr");
            const code = `S${String(sprintNumber).padStart(2, "0")}`;

            if (oldActive) {
              const oldSprintId = oldActive.id;
              oldActive.status = "completed";
              for (const developer of draft.users.filter(
                (user) => isDeveloperRole(user.role) && teamMemberIds.has(user.id),
              )) {
                const contributed =
                  draft.tasks.some(
                    (task) => task.sprintId === oldSprintId && task.assigneeId === developer.id,
                  ) ||
                  draft.commitments.some(
                    (commitment) =>
                      commitment.sprintId === oldSprintId && commitment.userId === developer.id,
                  );
                if (!contributed) continue;
                awardXp(
                  draft,
                  {
                    ruleId: "sprint_finished",
                    userId: developer.id,
                    sourceId: oldSprintId,
                    reason: `Completed ${oldActive.code} — ${oldActive.name}`,
                    idempotencyKey: `sprint-finished:${oldSprintId}:${developer.id}`,
                  },
                  at,
                );
                evaluateAchievements(draft, developer.id, at);
              }
            }

            draft.sprints.unshift({
              id: sprintId,
              teamId,
              code,
              name,
              description: input.description.trim(),
              startDate: input.startDate,
              endDate: input.endDate,
              status: "active",
              objectives: objectives.map((objective) => ({
                id: newId("obj"),
                title: objective.title,
                description: objective.description,
              })),
            });

            assignments.forEach((assignment, index) => {
              draft.responsibilities.push({
                id: newId("res"),
                sprintId,
                userId: assignment.userId,
                title: assignment.title.trim(),
                summary: assignment.summary.trim(),
                expectations: assignment.expectations.trim(),
                color: GOAL_CYCLE[index % GOAL_CYCLE.length],
                origin: "assigned",
                createdAt: at,
              });
            });

            for (const assignment of assignments) {
              const user = draft.users.find((item) => item.id === assignment.userId);
              if (!user) continue;
              addNotification(draft, {
                userId: user.id,
                kind: "sprint",
                title: `You're assigned to ${name}`,
                body: `${code} · Your responsibility: ${assignment.title.trim()}. Shape your plan when the planning window opens.`,
                href: isDeveloperRole(user.role) ? "/planning" : "/board",
                at,
              });
            }
            addActivity(draft, {
              actorId: actor.id,
              kind: "sprint",
              text: `created ${name}`,
              href: "/board",
              at,
            });
            result = {
              ok: true,
              id: sprintId,
              message: `${name} created for ${team.name} with ${objectives.length} objective${objectives.length === 1 ? "" : "s"} and ${assignments.length} assignment${assignments.length === 1 ? "" : "s"}.`,
            };
          }),
        );
        return result;
      },

      startRetrospective: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "start_retrospective")) {
              result = { ok: false, message: "Only a lead developer can open a retrospective." };
              return;
            }
            const sprint = draft.sprints.find((item) => item.id === input.sprintId);
            if (!sprint) {
              result = { ok: false, message: "That sprint no longer exists." };
              return;
            }
            const at = tick(draft);
            const id = newId("retro");
            draft.retrospectives.unshift({
              id,
              sprintId: sprint.id,
              status: "collecting",
              summary: input.summary.trim(),
              whatWorked: input.whatWorked.map((item) => item.trim()).filter(Boolean),
              whatDidnt: input.whatDidnt.map((item) => item.trim()).filter(Boolean),
              experiments: input.experiments
                .filter((item) => item.title.trim())
                .map((item) => ({
                  id: newId("exp"),
                  title: item.title.trim(),
                  ownerId: item.ownerId,
                  status: "trying" as const,
                })),
              participation: 0,
              createdAt: at,
            });
            addActivity(draft, {
              actorId: actor.id,
              kind: "retro",
              text: `started a retrospective for ${sprint.code}`,
              href: "/insights",
              at,
            });
            result = {
              ok: true,
              id,
              message: "Retrospective opened. Capture the team's themes from your retro conversation.",
            };
          }),
        );
        return result;
      },

      // ---------------------------------------------------------------------
      // Timeline
      // ---------------------------------------------------------------------

      createTimelinePhase: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_timeline")) {
              result = {
                ok: false,
                message: "Only a lead developer or supervisor can shape the timeline.",
              };
              return;
            }
            const team = draft.teams.find((item) => item.id === draft.activeTeamId);
            if (!team) {
              result = { ok: false, message: "Create or select a team before adding a timeline phase." };
              return;
            }
            const title = input.title.trim();
            const description = input.description.trim();
            if (title.length < 3) {
              result = { ok: false, message: "Give this phase a descriptive title." };
              return;
            }
            if (!input.startDate || !input.endDate || input.endDate < input.startDate) {
              result = { ok: false, message: "Choose a valid start and end date." };
              return;
            }
            const at = tick(draft);
            const id = newId("phase");
            const highlighted = Boolean(input.highlighted);
            if (highlighted) {
              for (const item of draft.timelinePhases) {
                if (item.teamId === team.id) item.highlighted = false;
              }
            }
            const phase: TimelinePhase = {
              id,
              teamId: team.id,
              title,
              description,
              startDate: input.startDate,
              endDate: input.endDate,
              highlighted,
              notifyOnStart: input.notifyOnStart,
              createdAt: at,
              updatedAt: at,
            };
            draft.timelinePhases.push(phase);
            const today = dateOnly(at);
            let emailed = 0;
            if (
              phase.notifyOnStart &&
              phase.startDate <= today &&
              phase.endDate >= today
            ) {
              emailed = deliverTimelinePhaseEmail(draft, phase, actor, at);
            }
            result = {
              ok: true,
              id,
              message:
                emailed > 0
                  ? `Phase “${title}” added. Phase email sent to ${emailed} teammate${emailed === 1 ? "" : "s"}.`
                  : `Phase “${title}” added to the ${team.name} timeline.`,
            };
          }),
        );
        return result;
      },

      updateTimelinePhase: (phaseId, patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_timeline")) {
              result = {
                ok: false,
                message: "Only a lead developer or supervisor can shape the timeline.",
              };
              return;
            }
            const phase = draft.timelinePhases.find(
              (item) => item.id === phaseId && item.teamId === draft.activeTeamId,
            );
            if (!phase) {
              result = { ok: false, message: "That phase is not part of the active team." };
              return;
            }
            const title = patch.title !== undefined ? patch.title.trim() : phase.title;
            const description =
              patch.description !== undefined ? patch.description.trim() : phase.description;
            const startDate = patch.startDate ?? phase.startDate;
            const endDate = patch.endDate ?? phase.endDate;
            if (title.length < 3) {
              result = { ok: false, message: "Give this phase a descriptive title." };
              return;
            }
            if (!startDate || !endDate || endDate < startDate) {
              result = { ok: false, message: "Choose a valid start and end date." };
              return;
            }
            const at = tick(draft);
            phase.title = title;
            phase.description = description;
            phase.startDate = startDate;
            phase.endDate = endDate;
            phase.updatedAt = at;
            if (patch.highlighted !== undefined) {
              if (patch.highlighted) {
                for (const item of draft.timelinePhases) {
                  if (item.teamId === phase.teamId) item.highlighted = false;
                }
              }
              phase.highlighted = patch.highlighted;
            }
            if (patch.notifyOnStart !== undefined) {
              phase.notifyOnStart = patch.notifyOnStart;
            }
            const today = dateOnly(at);
            let emailed = 0;
            if (
              phase.notifyOnStart &&
              phase.startDate <= today &&
              phase.endDate >= today &&
              !draft.timelineEmails.some((email) => email.phaseId === phase.id)
            ) {
              emailed = deliverTimelinePhaseEmail(draft, phase, actor, at);
            }
            result = {
              ok: true,
              message:
                emailed > 0
                  ? `Phase updated. Phase email sent to ${emailed} teammate${emailed === 1 ? "" : "s"}.`
                  : "Phase updated.",
            };
          }),
        );
        return result;
      },

      deleteTimelinePhase: (phaseId) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_timeline")) {
              result = {
                ok: false,
                message: "Only a lead developer or supervisor can shape the timeline.",
              };
              return;
            }
            const index = draft.timelinePhases.findIndex(
              (item) => item.id === phaseId && item.teamId === draft.activeTeamId,
            );
            if (index < 0) {
              result = { ok: false, message: "That phase is not part of the active team." };
              return;
            }
            const [removed] = draft.timelinePhases.splice(index, 1);
            draft.timelineEmails = draft.timelineEmails.filter(
              (email) => email.phaseId !== removed.id,
            );
            result = { ok: true, message: `Phase “${removed.title}” removed.` };
          }),
        );
        return result;
      },

      sendTimelinePhaseEmail: (phaseId) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_timeline")) {
              result = {
                ok: false,
                message: "Only a lead developer or supervisor can email the team about a phase.",
              };
              return;
            }
            const phase = draft.timelinePhases.find(
              (item) => item.id === phaseId && item.teamId === draft.activeTeamId,
            );
            if (!phase) {
              result = { ok: false, message: "That phase is not part of the active team." };
              return;
            }
            const at = tick(draft);
            const count = deliverTimelinePhaseEmail(draft, phase, actor, at);
            result = {
              ok: true,
              message:
                count > 0
                  ? `Phase email logged for ${count} teammate${count === 1 ? "" : "s"}. In-app reminders were sent; no real email leaves this prototype.`
                  : "No teammates to notify yet.",
            };
          }),
        );
        return result;
      },

      // ---------------------------------------------------------------------
      // Settings and people
      // ---------------------------------------------------------------------

      updateProfile: (patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            const name = patch.name.trim();
            if (name.length < 2) {
              result = { ok: false, message: "A profile needs a name." };
              return;
            }
            actor.name = name;
            actor.title = patch.title.trim() || actor.title;
            result = { ok: true, message: "Profile updated." };
          }),
        );
        return result;
      },

      updateNotificationPrefs: (patch) => {
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            actor.notificationPrefs.inApp =
              patch.inApp ?? actor.notificationPrefs.inApp;
            actor.notificationPrefs.emailDigest =
              patch.emailDigest ?? actor.notificationPrefs.emailDigest;
          }),
        );
        return { ok: true, message: "Notification preferences saved." };
      },

      updateNotificationRule: (ruleId, patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_settings")) {
              result = { ok: false, message: "Only a lead developer can edit notification schedules." };
              return;
            }
            const rule = draft.settings.notificationRules.find((item) => item.id === ruleId);
            if (!rule) {
              result = { ok: false, message: "That reminder no longer exists." };
              return;
            }
            if (patch.day !== undefined) rule.day = patch.day;
            if (patch.time !== undefined) rule.time = patch.time;
            if (patch.enabled !== undefined) rule.enabled = patch.enabled;
            result = { ok: true };
          }),
        );
        return result;
      },

      updateXpRule: (ruleId, patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_gamification")) {
              result = { ok: false, message: "Only a lead developer can change XP rules." };
              return;
            }
            const rule = draft.settings.xpRules.find((item) => item.id === ruleId);
            if (!rule) {
              result = { ok: false, message: "That XP rule no longer exists." };
              return;
            }
            if (patch.xp !== undefined) {
              if (!Number.isFinite(patch.xp) || patch.xp < 0 || patch.xp > 1000) {
                result = { ok: false, message: "XP values must be between 0 and 1000." };
                return;
              }
              rule.xp = Math.round(patch.xp);
            }
            if (patch.enabled !== undefined) rule.enabled = patch.enabled;
            result = { ok: true, message: "XP rule saved. It applies to future awards only." };
          }),
        );
        return result;
      },

      updateWorkspaceSettings: (patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_settings")) {
              result = { ok: false, message: "Only a lead developer can change workspace defaults." };
              return;
            }
            const next = { ...draft.settings.workspace, ...patch };
            if (
              !Number.isFinite(next.defaultSprintDays) ||
              next.defaultSprintDays < 3 ||
              next.defaultSprintDays > 30
            ) {
              result = { ok: false, message: "Sprint length must be between 3 and 30 days." };
              return;
            }
            draft.settings.workspace = next;
            result = { ok: true, message: "Workspace defaults saved." };
          }),
        );
        return result;
      },

      createTeam: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_people")) {
              result = { ok: false, message: "Only a lead developer can create a team." };
              return;
            }
            const name = input.name.trim();
            if (name.length < 2) {
              result = { ok: false, message: "Give your team a name." };
              return;
            }
            if (
              draft.teams.some((team) => team.name.toLowerCase() === name.toLowerCase())
            ) {
              result = { ok: false, message: "A team with that name already exists." };
              return;
            }
            const at = tick(draft);
            const teamId = newId("team");
            const description = input.description.trim();
            draft.teams.push({ id: teamId, name, description });
            draft.activeTeamId = teamId;
            draft.teamMembers.push({
              id: newId("tm"),
              teamId,
              userId: actor.id,
              teamRole: "lead",
              joinedAt: dateOnly(at),
            });
            getOrCreateStreak(draft, actor.id, teamId);
            addActivity(draft, {
              actorId: actor.id,
              kind: "people",
              text: `created the team ${name}`,
              href: "/workspace",
              at,
            });
            result = {
              ok: true,
              id: teamId,
              message: `Team “${name}” created and set as active. Invite a supervisor and developers next.`,
            };
          }),
        );
        return result;
      },

      updateTeam: (patch) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_people")) {
              result = { ok: false, message: "Only a lead developer can edit the team profile." };
              return;
            }
            const team = draft.teams.find((item) => item.id === draft.activeTeamId);
            if (!team) {
              result = { ok: false, message: "Create a team before updating it." };
              return;
            }
            const name = patch.name.trim();
            if (!name) {
              result = { ok: false, message: "The team needs a name." };
              return;
            }
            if (
              draft.teams.some(
                (item) =>
                  item.id !== team.id && item.name.toLowerCase() === name.toLowerCase(),
              )
            ) {
              result = { ok: false, message: "A team with that name already exists." };
              return;
            }
            team.name = name;
            team.description = patch.description.trim();
            result = { ok: true, message: "Team profile saved." };
          }),
        );
        return result;
      },

      updateMemberRole: (userId, role) => {
        let result: ActionResult = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_people")) {
              result = { ok: false, message: "Only a lead developer can change roles." };
              return;
            }
            const target = draft.users.find((user) => user.id === userId);
            if (!target) {
              result = { ok: false, message: "That member no longer exists." };
              return;
            }
            if (target.role === role) {
              result = { ok: true };
              return;
            }
            if (target.id === actor.id) {
              result = {
                ok: false,
                message: "You cannot change your own role. Ask another lead developer to do it.",
              };
              return;
            }
            if (target.role === "lead" && role !== "lead") {
              const leadDevelopers = draft.users.filter((user) => user.role === "lead");
              if (leadDevelopers.length <= 1) {
                result = { ok: false, message: "The workspace needs at least one lead developer." };
                return;
              }
            }
            const at = tick(draft);
            target.role = role;
            const membership = draft.teamMembers.find(
              (member) =>
                member.userId === userId && member.teamId === draft.activeTeamId,
            );
            if (membership) {
              membership.teamRole = role === "lead" ? "lead" : "member";
            }
            addActivity(draft, {
              actorId: actor.id,
              kind: "people",
              text: `changed ${target.name}'s role to ${ROLE_LABEL[role]}`,
              href: "/settings?tab=team",
              at,
            });
            addNotification(draft, {
              userId: target.id,
              kind: "system",
              title: `Your ERGON role is now ${ROLE_LABEL[role]}`,
              body: `${actor.name} updated your access. Your navigation and permissions update automatically.`,
              href: "/",
              at,
            });
            result = { ok: true, message: `${target.name} is now a ${ROLE_LABEL[role]}.` };
          }),
        );
        return result;
      },

      inviteMember: (input) => {
        let result: ActionResultWithId = { ok: false };
        set(
          produce((draft: StoreDraft) => {
            const actor = currentUser(draft);
            if (!can(actor.role, "manage_people")) {
              result = { ok: false, message: "Only a lead developer can invite members." };
              return;
            }
            const team = draft.teams.find((item) => item.id === draft.activeTeamId);
            if (!team) {
              result = { ok: false, message: "Create a team before inviting members." };
              return;
            }
            const name = input.name.trim();
            const email = input.email.trim().toLowerCase();
            if (name.length < 2) {
              result = { ok: false, message: "Add the member's full name." };
              return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              result = { ok: false, message: "Enter a valid email address." };
              return;
            }
            const existingUser = draft.users.find(
              (user) => user.email.toLowerCase() === email,
            );
            if (
              existingUser &&
              draft.teamMembers.some(
                (member) =>
                  member.teamId === team.id && member.userId === existingUser.id,
              )
            ) {
              result = { ok: false, message: "That person is already on this team." };
              return;
            }
            const at = tick(draft);
            let userId: string;
            let assignedRole: Role;
            let userName = name;
            if (existingUser) {
              userId = existingUser.id;
              assignedRole = existingUser.role;
              userName = existingUser.name;
            } else {
              userId = newId("usr");
              assignedRole = input.role;
              draft.users.push({
                id: userId,
                name,
                email,
                role: input.role,
                title: input.title.trim() || ROLE_LABEL[input.role],
                avatarTone: AVATAR_CYCLE[draft.users.length % AVATAR_CYCLE.length],
                timezone: draft.settings.workspace.timezone,
                notificationPrefs: { inApp: true, emailDigest: false },
              });
            }
            draft.teamMembers.push({
              id: newId("tm"),
              teamId: team.id,
              userId,
              teamRole: assignedRole === "lead" ? "lead" : "member",
              joinedAt: dateOnly(at),
            });
            getOrCreateStreak(draft, userId, team.id);
            addActivity(draft, {
              actorId: actor.id,
              kind: "people",
              text: existingUser
                ? `added ${userName} to ${team.name}`
                : `invited ${name} to ${team.name} as ${ROLE_LABEL[input.role]}`,
              href: "/workspace",
              at,
            });
            addNotification(draft, {
              userId,
              kind: "system",
              title: existingUser ? `Added to ${team.name}` : "Welcome to ERGON",
              body: `${actor.name} added you to ${team.name} as a ${ROLE_LABEL[assignedRole]}.`,
              href: "/workspace",
              at,
            });
            result = {
              ok: true,
              id: userId,
              message: existingUser
                ? `${userName} added to ${team.name} with their existing ${ROLE_LABEL[assignedRole]} role.`
                : `${name} added as ${ROLE_LABEL[assignedRole]}.`,
            };
          }),
        );
        return result;
      },
    }),
    {
      name: "ergon-mock-v7",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
    },
  ),
);

// ---------------------------------------------------------------------------
// Local constants used by actions
// ---------------------------------------------------------------------------

const STATUS_LABELS: Record<TaskStatus, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In Progress",
  in_review: "In Review",
  done: "Done",
};

function statusLabel(status: TaskStatus): string {
  return STATUS_LABELS[status];
}

function objectiveProgress(
  draft: StoreDraft,
  sprintId: string,
  objectiveId: string,
  baseline?: number,
): number {
  const weights: Record<TaskStatus, number> = {
    backlog: 0,
    todo: 10,
    in_progress: 50,
    in_review: 80,
    done: 100,
  };
  const related = draft.tasks.filter(
    (task) => task.sprintId === sprintId && task.objectiveId === objectiveId,
  );
  if (related.length === 0) return baseline ?? 0;
  return Math.round(
    related.reduce((sum, task) => sum + weights[task.status], 0) / related.length,
  );
}

function approvalKindLabel(kind: ApprovalKind): string {
  const labels: Record<ApprovalKind, string> = {
    scope_change: "Scope change",
    new_feature: "New feature",
    architecture: "Architecture",
    cost: "Infrastructure cost",
    production: "Production-critical",
  };
  return labels[kind];
}
