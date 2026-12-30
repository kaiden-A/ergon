import { addDaysISO, dateOnly, dayDiff, eachDay, fmtDate, TASK_STATUS_META } from "@/lib/format";
import { isDeveloperRole } from "@/lib/permissions";
import { clamp } from "@/lib/utils";
import type {
  Achievement,
  AppData,
  Blocker,
  Commitment,
  Objective,
  PlanStatus,
  Project,
  Responsibility,
  ReviewOutcome,
  Role,
  Sprint,
  Team,
  Task,
  TeamAchievement,
  TimelineEmail,
  TimelinePhase,
  User,
  WeeklyPlan,
  WeeklyReview,
  XpRuleId,
} from "@/lib/types";

export const LEVEL_THRESHOLDS = [0, 120, 300, 550, 850, 1200, 1650, 2150];
export const LEVEL_TITLES = [
  "Newcomer",
  "Contributor",
  "Builder",
  "Owner",
  "Momentum Maker",
  "Systems Thinker",
  "Sprint Architect",
  "ERGON Fellow",
];

export interface SprintWeek {
  key: string;
  label: string;
  index: number;
  weekStart: string;
  weekEnd: string;
}

export type EffectivePlanStatus = PlanStatus;

export interface ObjectiveRow {
  objective: Objective;
  progress: number;
  status: "done" | "at_risk" | "on_track" | "planned";
  taskCount: number;
  doneCount: number;
}

export function getActiveTeam(state: AppData): Team | undefined {
  return state.teams.find((team) => team.id === state.activeTeamId) ?? state.teams[0];
}

export function getTeam(state: AppData, teamId: string): Team | undefined {
  return state.teams.find((team) => team.id === teamId);
}

export function getTeamSprints(state: AppData, teamId?: string | null): Sprint[] {
  const resolvedTeamId = teamId ?? state.activeTeamId ?? state.teams[0]?.id;
  if (!resolvedTeamId) return [];
  return state.sprints.filter((sprint) => sprint.teamId === resolvedTeamId);
}

export function getTeamSprintIds(state: AppData, teamId?: string | null): Set<string> {
  return new Set(getTeamSprints(state, teamId).map((sprint) => sprint.id));
}

/** Projects of a team (defaults to the active team), in creation order. */
export function getProjectsForTeam(state: AppData, teamId?: string | null): Project[] {
  const resolvedTeamId = teamId ?? state.activeTeamId ?? state.teams[0]?.id;
  if (!resolvedTeamId) return [];
  return state.projects.filter((project) => project.teamId === resolvedTeamId);
}

/** The project whose board is showing. Falls back to the team's first project. */
export function getActiveProject(
  state: AppData & { activeProjectId?: string | null },
): Project | undefined {
  const projects = getProjectsForTeam(state);
  return projects.find((project) => project.id === state.activeProjectId) ?? projects[0];
}

/** Sprints belonging to one project: its own board and its own S01, S02… numbering. */
export function getProjectSprints(state: AppData, projectId: string | undefined): Sprint[] {
  if (!projectId) return [];
  return state.sprints.filter((sprint) => sprint.projectId === projectId);
}

export function getTeamsForUser(state: AppData, userId = state.currentUserId): Team[] {
  const user = getUser(state, userId);
  if (user?.role === "lead") return state.teams;
  const teamIds = new Set(
    state.teamMembers
      .filter((member) => member.userId === userId)
      .map((member) => member.teamId),
  );
  return state.teams.filter((team) => teamIds.has(team.id));
}

export function getActiveSprint(state: AppData): Sprint | undefined {
  // The active sprint belongs to the active project's board.
  const project = getActiveProject(state);
  if (project) {
    const projectSprints = getProjectSprints(state, project.id);
    return projectSprints.find((sprint) => sprint.status === "active") ?? projectSprints[0];
  }
  const teamSprints = getTeamSprints(state);
  return (
    teamSprints.find((sprint) => sprint.status === "active") ??
    teamSprints[0]
  );
}

export function getSprint(state: AppData, sprintId: string): Sprint | undefined {
  return state.sprints.find((sprint) => sprint.id === sprintId);
}

export function getCurrentUser(state: AppData): User {
  return (
    state.users.find((user) => user.id === state.currentUserId) ?? state.users[0]
  );
}

export function getUser(state: AppData, userId: string | undefined): User | undefined {
  if (!userId) return undefined;
  return state.users.find((user) => user.id === userId);
}

export function getUserName(state: AppData, userId: string | undefined): string {
  return getUser(state, userId)?.name ?? "Unassigned";
}

export function getTeamUsers(state: AppData, teamId?: string | null): User[] {
  const resolvedTeamId = teamId ?? state.activeTeamId ?? state.teams[0]?.id;
  if (!resolvedTeamId) return [];
  const ids = new Set(
    state.teamMembers
      .filter((member) => member.teamId === resolvedTeamId)
      .map((member) => member.userId),
  );
  return state.users.filter((user) => ids.has(user.id));
}

export function getDevelopers(state: AppData, teamId?: string | null): User[] {
  return getTeamUsers(state, teamId).filter((user) => isDeveloperRole(user.role));
}

export function getSupervisors(state: AppData, teamId?: string | null): User[] {
  return getTeamUsers(state, teamId).filter((user) => user.role === "supervisor");
}

export function getPrimarySupervisor(state: AppData, teamId?: string | null): User | undefined {
  return getSupervisors(state, teamId)[0];
}

export function getLeadDevelopers(state: AppData, teamId?: string | null): User[] {
  return getTeamUsers(state, teamId).filter((user) => user.role === "lead");
}

export function getPrimaryLeadDeveloper(state: AppData, teamId?: string | null): User | undefined {
  return getLeadDevelopers(state, teamId)[0];
}

export function getSprintWeeks(sprint: Sprint | undefined): SprintWeek[] {
  if (!sprint) return [];
  const weeks: SprintWeek[] = [];
  let cursor = sprint.startDate;
  let index = 0;
  while (cursor <= sprint.endDate) {
    const rawEnd = addDaysISO(cursor, 6);
    const weekEnd = rawEnd <= sprint.endDate ? rawEnd : sprint.endDate;
    weeks.push({
      key: `${sprint.id}_w${index + 1}`,
      label: `Week ${index + 1}`,
      index,
      weekStart: cursor,
      weekEnd,
    });
    cursor = addDaysISO(cursor, 7);
    index += 1;
  }
  return weeks;
}

export function getCurrentWeek(
  sprint: Sprint | undefined,
  demoNow: string,
): SprintWeek | undefined {
  const weeks = getSprintWeeks(sprint);
  if (weeks.length === 0) return undefined;
  const today = dateOnly(demoNow);
  return (
    weeks.find((week) => today >= week.weekStart && today <= week.weekEnd) ??
    (today < weeks[0].weekStart ? weeks[0] : weeks[weeks.length - 1])
  );
}

export function getPreviousWeek(
  sprint: Sprint | undefined,
  weekStart: string,
): SprintWeek | undefined {
  const weeks = getSprintWeeks(sprint);
  const index = weeks.findIndex((week) => week.weekStart === weekStart);
  return index > 0 ? weeks[index - 1] : undefined;
}

export function getNextWeek(
  sprint: Sprint | undefined,
  weekStart: string,
): SprintWeek | undefined {
  const weeks = getSprintWeeks(sprint);
  const index = weeks.findIndex((week) => week.weekStart === weekStart);
  return index >= 0 ? weeks[index + 1] : undefined;
}

export function getSprintDays(sprint: Sprint): string[] {
  return eachDay(sprint.startDate, sprint.endDate);
}

export function getSprintDaysLeft(sprint: Sprint, demoNow: string): number {
  return Math.max(0, dayDiff(sprint.endDate, dateOnly(demoNow)));
}

export function getTasksForSprint(state: AppData, sprintId: string): Task[] {
  return state.tasks.filter((task) => task.sprintId === sprintId);
}

export function getTask(state: AppData, taskId: string): Task | undefined {
  return state.tasks.find((task) => task.id === taskId);
}

/**
 * Only the person doing the work can move a task forward.
 * Unassigned work can be placed by a lead developer until somebody owns it.
 */
export function canMoveTask(task: Task, user: User): boolean {
  if (!isDeveloperRole(user.role)) return false;
  if (task.assigneeId) return task.assigneeId === user.id;
  return user.role === "lead";
}

export function getOpenBlockersForTask(
  state: AppData,
  taskId: string,
): Blocker[] {
  return state.blockers.filter(
    (blocker) => blocker.taskId === taskId && blocker.status === "open",
  );
}

export function getObjectiveProgress(
  state: AppData,
  sprint: Sprint,
  objective: Objective,
): number {
  const tasks = state.tasks.filter(
    (task) => task.sprintId === sprint.id && task.objectiveId === objective.id,
  );
  if (tasks.length === 0) return objective.baselineProgress ?? 0;
  const total = tasks.reduce(
    (sum, task) => sum + TASK_STATUS_META[task.status].weight,
    0,
  );
  return Math.round(total / tasks.length);
}

export function getObjectiveRows(state: AppData, sprint: Sprint): ObjectiveRow[] {
  const sprintTasks = getTasksForSprint(state, sprint.id);
  return sprint.objectives.map((objective) => {
    const tasks = sprintTasks.filter(
      (task) => task.objectiveId === objective.id,
    );
    const progress = getObjectiveProgress(state, sprint, objective);
    const doneCount = tasks.filter((task) => task.status === "done").length;
    const hasBlocker = tasks.some(
      (task) =>
        getOpenBlockersForTask(state, task.id).length > 0 &&
        task.status !== "done",
    );
    let status: ObjectiveRow["status"] = "planned";
    if (progress >= 100) status = "done";
    else if (hasBlocker) status = "at_risk";
    else if (progress > 0) status = "on_track";
    return { objective, progress, status, taskCount: tasks.length, doneCount };
  });
}

export function getSprintProgress(state: AppData, sprint: Sprint): number {
  if (sprint.objectives.length === 0) return 0;
  const total = sprint.objectives.reduce(
    (sum, objective) => sum + getObjectiveProgress(state, sprint, objective),
    0,
  );
  return Math.round(total / sprint.objectives.length);
}

export function getContributorsForObjective(
  state: AppData,
  sprintId: string,
  objectiveId: string,
): string[] {
  const ids = new Set<string>();
  for (const task of state.tasks) {
    if (
      task.sprintId === sprintId &&
      task.objectiveId === objectiveId &&
      task.assigneeId
    ) {
      ids.add(task.assigneeId);
    }
  }
  return [...ids];
}

export function getPlan(
  state: AppData,
  userId: string,
  sprintId: string,
  weekStart: string,
): WeeklyPlan | undefined {
  return state.plans.find(
    (plan) =>
      plan.userId === userId &&
      plan.sprintId === sprintId &&
      plan.weekStart === weekStart,
  );
}

export function getCommitmentsForPlan(
  state: AppData,
  planId: string | undefined,
): Commitment[] {
  if (!planId) return [];
  return state.commitments
    .filter((commitment) => commitment.planId === planId)
    .sort(
      (a, b) =>
        a.scheduledDate.localeCompare(b.scheduledDate) ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

export function getPlanStatus(
  plan: WeeklyPlan | undefined,
  commitments: Commitment[],
): EffectivePlanStatus {
  if (!plan) return "not_started";
  if (plan.status === "draft" && commitments.length === 0) return "not_started";
  return plan.status;
}

export interface WeekPlanBundle {
  weekStart: string;
  weekEnd: string;
  plan?: WeeklyPlan;
  commitments: Commitment[];
  status: EffectivePlanStatus;
}

export function getWeekPlanBundle(
  state: AppData,
  userId: string,
  week: SprintWeek,
  sprintId: string,
): WeekPlanBundle {
  const plan = getPlan(state, userId, sprintId, week.weekStart);
  const commitments = getCommitmentsForPlan(state, plan?.id);
  return {
    weekStart: week.weekStart,
    weekEnd: week.weekEnd,
    plan,
    commitments,
    status: getPlanStatus(plan, commitments),
  };
}

export function getCurrentWeekPlanBundle(
  state: AppData,
  userId: string,
  sprint = getActiveSprint(state),
): (WeekPlanBundle & { week?: SprintWeek; sprint?: Sprint }) | undefined {
  if (!sprint) return undefined;
  const week = getCurrentWeek(sprint, state.demoNow);
  if (!week) return undefined;
  return {
    ...getWeekPlanBundle(state, userId, week, sprint.id),
    week,
    sprint,
  };
}

export function getReviewForPlan(
  state: AppData,
  planId: string | undefined,
): WeeklyReview | undefined {
  if (!planId) return undefined;
  return state.reviews.find((review) => review.planId === planId);
}

export function getReviewForWeek(
  state: AppData,
  userId: string,
  sprintId: string,
  weekStart: string,
): WeeklyReview | undefined {
  return state.reviews.find(
    (review) =>
      review.userId === userId &&
      review.sprintId === sprintId &&
      review.weekStart === weekStart,
  );
}

export interface ReviewablePlan {
  plan: WeeklyPlan;
  commitments: Commitment[];
  review?: WeeklyReview;
  week?: SprintWeek;
}

export function getReviewablePlans(
  state: AppData,
  userId: string,
  sprintId?: string,
  options: { includeSubmitted?: boolean } = {},
): ReviewablePlan[] {
  const today = dateOnly(state.demoNow);
  const sprint = sprintId ? getSprint(state, sprintId) : getActiveSprint(state);
  const sorted = state.plans
    .filter(
      (plan) =>
        plan.userId === userId &&
        plan.weekEnd < today &&
        (!sprint || plan.sprintId === sprint.id),
    )
    .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  const results: ReviewablePlan[] = [];
  for (const plan of sorted) {
    const review = getReviewForPlan(state, plan.id);
    if (!options.includeSubmitted && review?.status === "submitted") continue;
    results.push({
      plan,
      commitments: getCommitmentsForPlan(state, plan.id),
      review,
      week: getSprintWeeks(sprint).find(
        (week) => week.weekStart === plan.weekStart,
      ),
    });
  }
  return results;
}

export function getReviewablePlan(
  state: AppData,
  userId: string,
  planId?: string,
): ReviewablePlan | undefined {
  const all = getReviewablePlans(state, userId, undefined, {
    includeSubmitted: true,
  });
  if (planId) {
    const exact = all.find((item) => item.plan.id === planId);
    if (exact) return exact;
  }
  return all[0];
}

export function getResponsibility(
  state: AppData,
  responsibilityId: string | undefined,
): Responsibility | undefined {
  if (!responsibilityId) return undefined;
  return state.responsibilities.find((item) => item.id === responsibilityId);
}

export function getResponsibilitiesForUser(
  state: AppData,
  userId: string,
  sprintId?: string,
): Responsibility[] {
  const active = getActiveSprint(state);
  const targetSprintId = sprintId ?? active?.id;
  return state.responsibilities.filter(
    (item) => item.userId === userId && item.sprintId === targetSprintId,
  );
}

export function getTaskStatsForResponsibility(state: AppData, responsibilityId: string) {
  const tasks = state.tasks.filter(
    (task) => task.responsibilityId === responsibilityId,
  );
  const done = tasks.filter((task) => task.status === "done").length;
  return { total: tasks.length, done, progress: tasks.length ? Math.round((done / tasks.length) * 100) : 0 };
}

export function getTasksForUser(
  state: AppData,
  userId: string,
  sprintId?: string,
): Task[] {
  return state.tasks.filter(
    (task) => task.assigneeId === userId && (!sprintId || task.sprintId === sprintId),
  );
}

export function getReviewStatusForUserWeek(
  state: AppData,
  userId: string,
  sprintId: string,
  weekStart: string,
): "submitted" | "draft" | "not_started" {
  const review = getReviewForWeek(state, userId, sprintId, weekStart);
  if (!review) return "not_started";
  return review.status;
}

export interface PlanParticipation {
  total: number;
  submitted: number;
  approved: number;
  draft: number;
  notStarted: number;
}

export function getPlanParticipation(
  state: AppData,
  sprintId: string,
  weekStart: string,
): PlanParticipation {
  const devs = getDevelopers(state);
  const result: PlanParticipation = {
    total: devs.length,
    submitted: 0,
    approved: 0,
    draft: 0,
    notStarted: 0,
  };
  for (const dev of devs) {
    const plan = getPlan(state, dev.id, sprintId, weekStart);
    const commitments = getCommitmentsForPlan(state, plan?.id);
    const status = getPlanStatus(plan, commitments);
    if (status === "approved") {
      result.approved += 1;
      result.submitted += 1;
    } else if (status === "submitted" || status === "changes_requested") {
      result.submitted += 1;
    } else if (status === "draft") {
      result.draft += 1;
    } else {
      result.notStarted += 1;
    }
  }
  return result;
}

export interface ReviewParticipation {
  total: number;
  submitted: number;
  draft: number;
  notStarted: number;
}

export function getReviewParticipation(
  state: AppData,
  sprintId: string,
  weekStart: string,
): ReviewParticipation {
  const devs = getDevelopers(state);
  const result: ReviewParticipation = {
    total: devs.length,
    submitted: 0,
    draft: 0,
    notStarted: 0,
  };
  for (const dev of devs) {
    const status = getReviewStatusForUserWeek(state, dev.id, sprintId, weekStart);
    if (status === "submitted") result.submitted += 1;
    else if (status === "draft") result.draft += 1;
    else result.notStarted += 1;
  }
  return result;
}

export function getPendingPlanReviews(state: AppData, sprint = getActiveSprint(state)) {
  if (!sprint) return [];
  const week = getCurrentWeek(sprint, state.demoNow);
  if (!week) return [];
  return state.plans
    .filter((plan) => plan.sprintId === sprint.id && plan.weekStart === week.weekStart && plan.status === "submitted")
    .sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));
}

export function getOpenBlockers(state: AppData, sprintId?: string): Blocker[] {
  const allowedSprints = sprintId ? new Set([sprintId]) : getTeamSprintIds(state);
  return state.blockers
    .filter(
      (blocker) =>
        blocker.status === "open" && allowedSprints.has(blocker.sprintId),
    )
    .sort((a, b) => a.reportedAt.localeCompare(b.reportedAt));
}

export function getResolvedBlockers(state: AppData, sprintId?: string): Blocker[] {
  const allowedSprints = sprintId ? new Set([sprintId]) : getTeamSprintIds(state);
  return state.blockers.filter(
    (blocker) =>
      blocker.status === "resolved" && allowedSprints.has(blocker.sprintId),
  );
}

export function getUnfinishedCommitments(
  state: AppData,
  sprintId: string,
): {
  commitment: Commitment;
  user?: User;
  outcome: ReviewOutcome;
  note: string;
}[] {
  return state.commitments
    .filter(
      (commitment) =>
        commitment.sprintId === sprintId &&
        (commitment.reviewOutcome === "partial" ||
          commitment.reviewOutcome === "not_completed"),
    )
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
    .map((commitment) => ({
      commitment,
      user: getUser(state, commitment.userId),
      outcome: commitment.reviewOutcome as ReviewOutcome,
      note: commitment.outcomeNote ?? "",
    }));
}

export function getNotificationsForUser(
  state: AppData,
  userId: string,
): AppData["notifications"] {
  return state.notifications
    .filter((notification) => notification.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getUnreadCount(state: AppData, userId: string): number {
  return state.notifications.filter(
    (notification) => notification.userId === userId && !notification.readAt,
  ).length;
}

export function getActivity(state: AppData, limit = 8): AppData["activity"] {
  const teamId = state.activeTeamId;
  return [...state.activity]
    .filter((event) => !teamId || !event.teamId || event.teamId === teamId)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

export function getXpTotal(state: AppData, userId: string, teamId?: string | null): number {
  const resolvedTeamId = teamId ?? state.activeTeamId;
  return state.xpTransactions
    .filter((tx) => tx.userId === userId && (!resolvedTeamId || tx.teamId === resolvedTeamId))
    .reduce((sum, tx) => sum + tx.amount, 0);
}

export interface LevelInfo {
  level: number;
  title: string;
  xp: number;
  currentThreshold: number;
  nextThreshold: number | null;
  xpToNext: number;
  progress: number;
  isMax: boolean;
}

export function getLevelInfo(xp: number): LevelInfo {
  let index = 0;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i += 1) {
    if (xp >= LEVEL_THRESHOLDS[i]) index = i;
  }
  const currentThreshold = LEVEL_THRESHOLDS[index];
  const nextThreshold =
    index + 1 < LEVEL_THRESHOLDS.length ? LEVEL_THRESHOLDS[index + 1] : null;
  const progress = nextThreshold
    ? clamp(
        ((xp - currentThreshold) / (nextThreshold - currentThreshold)) * 100,
      )
    : 100;
  return {
    level: index + 1,
    title: LEVEL_TITLES[index] ?? "Contributor",
    xp,
    currentThreshold,
    nextThreshold,
    xpToNext: nextThreshold ? Math.max(0, nextThreshold - xp) : 0,
    progress,
    isMax: nextThreshold === null,
  };
}

export function getStreak(state: AppData, userId: string, teamId?: string | null) {
  const resolvedTeamId = teamId ?? state.activeTeamId ?? "";
  return (
    state.streaks.find(
      (streak) => streak.userId === userId && streak.teamId === resolvedTeamId,
    ) ?? {
      teamId: resolvedTeamId,
      userId,
      planningCount: 0,
      reviewCount: 0,
      bestPlanning: 0,
      bestReview: 0,
    }
  );
}

export function getXpTransactionsForUser(state: AppData, userId: string, teamId?: string | null) {
  const resolvedTeamId = teamId ?? state.activeTeamId;
  return state.xpTransactions
    .filter((tx) => tx.userId === userId && (!resolvedTeamId || tx.teamId === resolvedTeamId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getUserAchievements(
  state: AppData,
  userId: string,
  teamId?: string | null,
): { achievement: Achievement; earnedAt?: string }[] {
  const resolvedTeamId = teamId ?? state.activeTeamId ?? "";
  return state.achievements.map((achievement) => {
    const earned = state.userAchievements.find(
      (item) =>
        item.userId === userId &&
        item.achievementId === achievement.id &&
        item.teamId === resolvedTeamId,
    );
    return { achievement, earnedAt: earned?.earnedAt };
  });
}

export function getRecentRecognition(state: AppData, limit = 6) {
  const teamId = state.activeTeamId ?? "";
  return [...state.userAchievements]
    .filter((item) => item.teamId === teamId)
    .sort((a, b) => b.earnedAt.localeCompare(a.earnedAt))
    .slice(0, limit)
    .map((item) => ({
      ...item,
      achievement: state.achievements.find(
        (achievement) => achievement.id === item.achievementId,
      ),
      user: getUser(state, item.userId),
    }))
    .filter((item) => item.achievement && item.user);
}

export function getTeamRecognitionCount(state: AppData, teamId?: string | null): number {
  const resolvedTeamId = teamId ?? state.activeTeamId ?? "";
  return state.userAchievements.filter((item) => item.teamId === resolvedTeamId).length;
}

export interface TeamAchievementProgress {
  teamAchievement: TeamAchievement;
  current: number;
  target: number;
  percent: number;
  done: boolean;
  detail: string;
}

export function getTeamAchievementProgress(
  state: AppData,
  achievement: TeamAchievement,
  sprint = getActiveSprint(state),
): TeamAchievementProgress {
  let current = 0;
  let target = achievement.target;
  let detail = "";

  if (!sprint) {
    return {
      teamAchievement: achievement,
      current: 0,
      target,
      percent: 0,
      done: false,
      detail: "No active sprint yet",
    };
  }

  const devs = getDevelopers(state);
  const currentWeek = getCurrentWeek(sprint, state.demoNow);

  switch (achievement.metric) {
    case "all_planned": {
      target = Math.max(1, devs.length);
      const submitted = currentWeek
        ? devs.filter((dev) => {
            const plan = getPlan(state, dev.id, sprint.id, currentWeek.weekStart);
            const status = getPlanStatus(plan, getCommitmentsForPlan(state, plan?.id));
            return ["submitted", "changes_requested", "approved"].includes(status);
          }).length
        : 0;
      current = submitted;
      detail = `${submitted} of ${target} plans submitted`;
      break;
    }
    case "no_pending_reviews": {
      target = 1;
      const pending = currentWeek
        ? getPendingPlanReviews(state, sprint).length
        : 0;
      current = pending === 0 ? 1 : 0;
      detail =
        pending === 0
          ? "Review queue is clear"
          : `${pending} plan${pending === 1 ? "" : "s"} waiting for review`;
      break;
    }
    case "no_open_blockers": {
      const sprintBlockers = state.blockers.filter(
        (blocker) => blocker.sprintId === sprint.id,
      );
      const resolved = sprintBlockers.filter(
        (blocker) => blocker.status === "resolved",
      ).length;
      const total = sprintBlockers.length;
      if (total === 0) {
        current = target;
        detail = "No blockers this sprint";
      } else {
        current = Math.min(target, resolved);
        detail = `${resolved} of ${total} blockers resolved`;
      }
      break;
    }
    case "docs_done": {
      target = achievement.target;
      const docsDone = state.tasks.filter(
        (task) =>
          task.sprintId === sprint.id &&
          task.status === "done" &&
          task.labels.includes("docs"),
      ).length;
      current = Math.min(target, docsDone);
      detail = `${docsDone} of ${target} docs shipped`;
      break;
    }
    case "objective_shipped": {
      target = achievement.target;
      const shipped = sprint.objectives.filter(
        (objective) => getObjectiveProgress(state, sprint, objective) >= 100,
      ).length;
      current = Math.min(target, shipped);
      detail = `${shipped} objective${shipped === 1 ? "" : "s"} shipped`;
      break;
    }
  }

  return {
    teamAchievement: achievement,
    current,
    target,
    percent: target > 0 ? clamp(Math.round((current / target) * 100)) : 0,
    done: current >= target,
    detail,
  };
}

export function getXpRuleValue(
  state: AppData,
  ruleId: XpRuleId,
): { xp: number; enabled: boolean } {
  const rule = state.settings.xpRules.find((item) => item.id === ruleId);
  return { xp: rule?.xp ?? 0, enabled: rule?.enabled ?? false };
}

export function getPendingApprovalCount(state: AppData, userId?: string): number {
  const allowedSprints = getTeamSprintIds(state);
  return state.approvals.filter(
    (approval) =>
      approval.status === "pending" &&
      allowedSprints.has(approval.sprintId) &&
      (!userId || approval.requesterId === userId),
  ).length;
}

export function getApprovalById(state: AppData, id: string) {
  return state.approvals.find((approval) => approval.id === id);
}

export type TimelinePhaseStatus = "past" | "current" | "upcoming";

export function getTimelinePhases(
  state: AppData,
  teamId = state.activeTeamId ?? state.teams[0]?.id ?? null,
): TimelinePhase[] {
  if (!teamId) return [];
  return state.timelinePhases
    .filter((phase) => phase.teamId === teamId)
    .sort(
      (a, b) =>
        a.startDate.localeCompare(b.startDate) ||
        a.createdAt.localeCompare(b.createdAt),
    );
}

export function getTimelinePhaseStatus(
  phase: TimelinePhase,
  today: string,
): TimelinePhaseStatus {
  if (phase.endDate < today) return "past";
  if (phase.startDate <= today && phase.endDate >= today) return "current";
  return "upcoming";
}

export function getTimelineEmails(
  state: AppData,
  teamId = state.activeTeamId ?? state.teams[0]?.id ?? null,
): TimelineEmail[] {
  if (!teamId) return [];
  return state.timelineEmails
    .filter((email) => email.teamId === teamId)
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt));
}

export function getRetrospectives(state: AppData, sprintId?: string) {
  const allowedSprints = sprintId ? new Set([sprintId]) : getTeamSprintIds(state);
  return state.retrospectives
    .filter((retro) => allowedSprints.has(retro.sprintId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getApprovalHistory(state: AppData, role: Role, userId: string) {
  const allowedSprints = getTeamSprintIds(state);
  const ownOnly = role === "developer";
  const visibleApprovals = state.approvals.filter(
    (approval) =>
      allowedSprints.has(approval.sprintId) &&
      (!ownOnly || approval.requesterId === userId),
  );
  const approvalEvents = visibleApprovals.flatMap((approval) =>
    approval.history
      .filter((event) => event.action !== "submitted")
      .map((event) => ({
        id: `${approval.id}_${event.id}`,
        at: event.at,
        type: "approval" as const,
        subject: approval.title,
        context: approval.kind,
        actorId: event.actorId,
        requesterId: approval.requesterId,
        status: approval.status,
        note: event.note,
        href: `/approvals?tab=requests&id=${approval.id}`,
      })),
  );
  const planEvents = state.plans
    .filter(
      (plan) =>
        plan.reviewedAt &&
        allowedSprints.has(plan.sprintId) &&
        (!ownOnly || plan.userId === userId),
    )
    .map((plan) => ({
      id: `${plan.id}_review`,
      at: plan.reviewedAt as string,
      type: "plan" as const,
      subject: `Week of ${fmtDate(plan.weekStart, "d MMM")} plan`,
      context: plan.userId,
      actorId: plan.reviewerId ?? "",
      requesterId: plan.userId,
      status: plan.status,
      note: plan.reviewComment,
      href: `/approvals?tab=plans&id=${plan.id}`,
    }));
  return [...approvalEvents, ...planEvents].sort((a, b) =>
    b.at.localeCompare(a.at),
  );
}

export function getApprovalActorLabel(action: string): string {
  switch (action) {
    case "approved":
      return "approved";
    case "rejected":
      return "rejected";
    case "changes_requested":
      return "requested changes";
    case "submitted":
      return "submitted";
    default:
      return action;
  }
}
