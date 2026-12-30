export type Role = "developer" | "supervisor" | "lead";

export type TaskStatus =
  | "backlog"
  | "todo"
  | "in_progress"
  | "in_review"
  | "done";

export type Priority = "low" | "medium" | "high" | "urgent";

export type PlanStatus =
  | "not_started"
  | "draft"
  | "submitted"
  | "changes_requested"
  | "approved";

export type ApprovalStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "changes_requested";

export type ApprovalKind =
  | "scope_change"
  | "new_feature"
  | "architecture"
  | "cost"
  | "production";

export type ReviewOutcome = "completed" | "partial" | "not_completed";

export type AvatarTone =
  | "mint"
  | "sky"
  | "violet"
  | "amber"
  | "coral"
  | "rose"
  | "slate";

export type NotificationKind =
  | "sprint"
  | "planning"
  | "plan_review"
  | "approval"
  | "blocker"
  | "review"
  | "achievement"
  | "system";

export type ActivityKind =
  | "task"
  | "plan"
  | "approval"
  | "blocker"
  | "review"
  | "sprint"
  | "retro"
  | "people"
  | "achievement";

export type GoalTone = "mint" | "sky" | "violet" | "amber" | "coral";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  title: string;
  avatarTone: AvatarTone;
  timezone: string;
  notificationPrefs: {
    inApp: boolean;
    emailDigest: boolean;
  };
}

export interface Team {
  id: string;
  name: string;
  description: string;
}

/** A project inside a team. Each project owns its own sprints and board. */
export interface Project {
  id: string;
  teamId: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  teamId: string;
  userId: string;
  teamRole: "lead" | "member";
  joinedAt: string;
}

export interface TimelinePhase {
  id: string;
  teamId: string;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  highlighted: boolean;
  notifyOnStart: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEmail {
  id: string;
  teamId: string;
  phaseId: string;
  phaseTitle: string;
  subject: string;
  body: string;
  sentAt: string;
  sentBy: string;
  recipientIds: string[];
}

export interface Objective {
  id: string;
  title: string;
  description: string;
  /** Used for historical objectives that have no task rows in the demo. */
  baselineProgress?: number;
}

export interface Sprint {
  id: string;
  teamId: string;
  projectId: string;
  code: string;
  name: string;
  description: string;
  startDate: string;
  endDate: string;
  status: "active" | "completed" | "upcoming";
  objectives: Objective[];
}

export interface Responsibility {
  id: string;
  sprintId: string;
  userId: string;
  title: string;
  summary: string;
  expectations: string;
  color: GoalTone;
  origin: "assigned" | "self_initiated";
  createdAt: string;
}

export interface SprintMilestone {
  id: string;
  title: string;
  weekStart: string;
  done: boolean;
}

export interface SprintIntent {
  id: string;
  sprintId: string;
  userId: string;
  summary: string;
  milestones: SprintMilestone[];
  updatedAt: string;
}

export interface WeeklyPlan {
  id: string;
  sprintId: string;
  userId: string;
  weekStart: string;
  weekEnd: string;
  status: PlanStatus;
  weeklyFocus: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewerId?: string;
  reviewComment?: string;
}

export interface Commitment {
  id: string;
  planId: string;
  sprintId: string;
  userId: string;
  responsibilityId?: string;
  title: string;
  description: string;
  expectedOutcome: string;
  priority: Priority;
  effortHours?: number;
  scheduledDate: string;
  completed: boolean;
  reviewOutcome?: ReviewOutcome;
  outcomeNote?: string;
  carriedFromId?: string;
  createdAt: string;
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskLink {
  id: string;
  label: string;
  url: string;
}

export interface Task {
  id: string;
  key: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: Priority;
  assigneeId?: string;
  reporterId: string;
  sprintId: string;
  responsibilityId?: string;
  commitmentId?: string;
  objectiveId?: string;
  dueDate?: string;
  labels: string[];
  links: TaskLink[];
  subtasks: Subtask[];
  selfInitiated: boolean;
  createdAt: string;
  updatedAt: string;
}

export type TaskUpdateKind =
  | "created"
  | "moved"
  | "comment"
  | "blocker"
  | "link"
  | "subtask"
  | "scope"
  | "update";

export interface TaskUpdate {
  id: string;
  taskId: string;
  userId: string;
  at: string;
  kind: TaskUpdateKind;
  message: string;
}

export interface Blocker {
  id: string;
  taskId: string;
  sprintId: string;
  reportedBy: string;
  description: string;
  reason: string;
  requiredAssistance: string;
  relevantPersonId?: string;
  relevantTeam: string;
  reportedAt: string;
  status: "open" | "resolved";
  resolvedBy?: string;
  resolvedAt?: string;
  resolutionNote?: string;
}

export type ApprovalAction =
  | "submitted"
  | "approved"
  | "rejected"
  | "changes_requested"
  | "commented";

export interface ApprovalHistoryEvent {
  id: string;
  at: string;
  actorId: string;
  action: ApprovalAction;
  note?: string;
}

export interface Approval {
  id: string;
  kind: ApprovalKind;
  title: string;
  description: string;
  reason: string;
  impact: string;
  effort: string;
  sprintId: string;
  requesterId: string;
  relatedTaskId?: string;
  submittedAt: string;
  status: ApprovalStatus;
  decidedBy?: string;
  decidedAt?: string;
  history: ApprovalHistoryEvent[];
}

export interface CommitmentReview {
  commitmentId: string;
  outcome: ReviewOutcome;
  note: string;
  carryForward: boolean;
}

export interface WeeklyReview {
  id: string;
  planId: string;
  sprintId: string;
  userId: string;
  weekStart: string;
  weekEnd: string;
  status: "draft" | "submitted";
  accomplished: string;
  prevented: string;
  improve: string;
  commitmentReviews: CommitmentReview[];
  submittedAt?: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href: string;
  createdAt: string;
  readAt?: string;
}

export interface Achievement {
  id: string;
  key:
    | "first_commit"
    | "consistent_developer"
    | "sprint_finisher"
    | "problem_solver"
    | "self_starter"
    | "team_player";
  title: string;
  description: string;
  hint: string;
  tone: GoalTone;
  icon: string;
}

export interface UserAchievement {
  id: string;
  teamId: string;
  userId: string;
  achievementId: string;
  earnedAt: string;
}

export type TeamAchievementMetric =
  | "all_planned"
  | "no_pending_reviews"
  | "no_open_blockers"
  | "docs_done"
  | "objective_shipped";

export interface TeamAchievement {
  id: string;
  title: string;
  description: string;
  metric: TeamAchievementMetric;
  target: number;
  tone: GoalTone;
}

export type XpRuleId =
  | "task_completed"
  | "weekly_plan_on_time"
  | "weekly_review"
  | "blocker_resolved"
  | "self_initiated"
  | "objective_shipped"
  | "sprint_finished";

export interface XpRule {
  id: XpRuleId;
  label: string;
  description: string;
  xp: number;
  enabled: boolean;
}

export interface XpTransaction {
  id: string;
  teamId: string;
  userId: string;
  ruleId: XpRuleId;
  amount: number;
  reason: string;
  sourceId?: string;
  idempotencyKey: string;
  createdAt: string;
}

export interface Streak {
  teamId: string;
  userId: string;
  planningCount: number;
  reviewCount: number;
  bestPlanning: number;
  bestReview: number;
  lastPlanWeekStart?: string;
  lastReviewWeekStart?: string;
}

export interface NotificationRule {
  id: string;
  label: string;
  description: string;
  day: string;
  time: string;
  audience: string;
  enabled: boolean;
}

export interface RetrospectiveExperiment {
  id: string;
  title: string;
  ownerId: string;
  status: "trying" | "adopted" | "paused";
}

export interface Retrospective {
  id: string;
  sprintId: string;
  status: "draft" | "collecting" | "published";
  summary: string;
  whatWorked: string[];
  whatDidnt: string[];
  experiments: RetrospectiveExperiment[];
  participation: number;
  createdAt: string;
  publishedAt?: string;
}

export interface ActivityEvent {
  id: string;
  teamId?: string;
  at: string;
  actorId: string;
  kind: ActivityKind;
  text: string;
  href?: string;
}

export interface WorkspaceSettings {
  defaultSprintDays: number;
  planningOpensDay: string;
  planDueDay: string;
  timezone: string;
}

export interface Settings {
  workspace: WorkspaceSettings;
  notificationRules: NotificationRule[];
  xpRules: XpRule[];
}

export interface AppData {
  demoNow: string;
  currentUserId: string;
  teams: Team[];
  activeTeamId: string | null;
  projects: Project[];
  users: User[];
  teamMembers: TeamMember[];
  sprints: Sprint[];
  responsibilities: Responsibility[];
  sprintIntents: SprintIntent[];
  plans: WeeklyPlan[];
  commitments: Commitment[];
  tasks: Task[];
  taskUpdates: TaskUpdate[];
  blockers: Blocker[];
  approvals: Approval[];
  reviews: WeeklyReview[];
  notifications: AppNotification[];
  achievements: Achievement[];
  userAchievements: UserAchievement[];
  teamAchievements: TeamAchievement[];
  timelinePhases: TimelinePhase[];
  timelineEmails: TimelineEmail[];
  xpTransactions: XpTransaction[];
  streaks: Streak[];
  retrospectives: Retrospective[];
  activity: ActivityEvent[];
  settings: Settings;
}

export interface XpAward {
  ruleId: XpRuleId;
  userId: string;
  sourceId?: string;
  reason: string;
  idempotencyKey: string;
}

export interface ActionResult {
  ok: boolean;
  message?: string;
  xp?: number;
  unlocked?: string[];
}
