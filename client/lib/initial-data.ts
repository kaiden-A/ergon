import { DEMO_NOW } from "@/lib/format";
import type {
  Achievement,
  AppData,
  NotificationRule,
  Settings,
  TeamAchievement,
  User,
  XpRule,
} from "@/lib/types";

/**
 * A workspace with no work in it yet.
 *
 * One bootstrap project manager owns the workspace so the app is usable on first load:
 * they invite a supervisor and developers, run the board, and create the first sprint.
 * Sprints, responsibilities, plans, commitments, tasks, approvals, blockers, reviews,
 * notifications, XP, achievements and history all start empty.
 */

const achievements: Achievement[] = [
  {
    id: "ach_first_commit",
    key: "first_commit",
    title: "First Commit",
    description: "Complete your first meaningful task on the board.",
    hint: "Move a task to Done.",
    tone: "amber",
    icon: "git-commit",
  },
  {
    id: "ach_consistent",
    key: "consistent_developer",
    title: "Consistent Developer",
    description: "Submit a weekly plan three weeks in a row.",
    hint: "Three consecutive weekly plans.",
    tone: "mint",
    icon: "calendar-check",
  },
  {
    id: "ach_sprint_finisher",
    key: "sprint_finisher",
    title: "Sprint Finisher",
    description: "Play your part in completing a full sprint.",
    hint: "Be part of a completed sprint.",
    tone: "violet",
    icon: "flag",
  },
  {
    id: "ach_problem_solver",
    key: "problem_solver",
    title: "Problem Solver",
    description: "Resolve a reported blocker for a teammate.",
    hint: "Resolve an open blocker.",
    tone: "sky",
    icon: "wrench",
  },
  {
    id: "ach_self_starter",
    key: "self_starter",
    title: "Self Starter",
    description: "Ship an improvement you identified yourself.",
    hint: "Complete a self-initiated task.",
    tone: "coral",
    icon: "lightbulb",
  },
  {
    id: "ach_team_player",
    key: "team_player",
    title: "Team Player",
    description: "Contribute to a shared sprint objective.",
    hint: "Help ship a sprint objective.",
    tone: "mint",
    icon: "users",
  },
];

const teamAchievements: TeamAchievement[] = [
  {
    id: "team_objective",
    title: "First light",
    description: "Ship one shared sprint objective as a team.",
    metric: "objective_shipped",
    target: 1,
    tone: "mint",
  },
  {
    id: "team_all_planned",
    title: "Everyone has a plan",
    description: "Every developer submits a plan for the current week.",
    metric: "all_planned",
    target: 4,
    tone: "violet",
  },
  {
    id: "team_zero_unreviewed",
    title: "Nothing left waiting",
    description: "Clear every submitted plan from the review queue.",
    metric: "no_pending_reviews",
    target: 1,
    tone: "sky",
  },
  {
    id: "team_no_blockers",
    title: "Clear the runway",
    description: "Resolve every blocker reported in this sprint.",
    metric: "no_open_blockers",
    target: 2,
    tone: "amber",
  },
  {
    id: "team_docs",
    title: "Docs that outlive us",
    description: "Finish three documentation tasks in this sprint.",
    metric: "docs_done",
    target: 3,
    tone: "mint",
  },
];

const xpRules: XpRule[] = [
  {
    id: "task_completed",
    label: "Deliver a meaningful task",
    description: "Awarded once when a task first reaches Done.",
    xp: 30,
    enabled: true,
  },
  {
    id: "weekly_plan_on_time",
    label: "Submit a weekly plan on time",
    description: "Awarded once per plan, on first submission by the due day.",
    xp: 40,
    enabled: true,
  },
  {
    id: "weekly_review",
    label: "Complete a weekly reflection",
    description: "Awarded once when a weekly review is submitted.",
    xp: 25,
    enabled: true,
  },
  {
    id: "blocker_resolved",
    label: "Resolve a team blocker",
    description: "Awarded to the person who resolves an open blocker.",
    xp: 35,
    enabled: true,
  },
  {
    id: "self_initiated",
    label: "Ship a self-started improvement",
    description: "Extra recognition for completing work you identified yourself.",
    xp: 45,
    enabled: true,
  },
  {
    id: "objective_shipped",
    label: "Contribute to a shipped objective",
    description: "Awarded once to each contributor when an objective is fully delivered.",
    xp: 100,
    enabled: true,
  },
  {
    id: "sprint_finished",
    label: "Finish a sprint",
    description: "Awarded when a sprint is completed with the team.",
    xp: 80,
    enabled: true,
  },
];

const notificationRules: NotificationRule[] = [
  {
    id: "plan_window",
    label: "Weekly planning window opens",
    description: "Give developers a nudge to shape the week ahead.",
    day: "Sunday",
    time: "18:00",
    audience: "Developers",
    enabled: true,
  },
  {
    id: "plan_due",
    label: "Weekly commitments due",
    description: "A same-day reminder before the Monday review window.",
    day: "Monday",
    time: "08:00",
    audience: "Developers",
    enabled: true,
  },
  {
    id: "progress_nudge",
    label: "Mid-week progress nudge",
    description: "A light check-in on commitments, not a status interrogation.",
    day: "Friday",
    time: "14:00",
    audience: "Developers",
    enabled: true,
  },
  {
    id: "review_reminder",
    label: "Weekly reflection reminder",
    description: "Remind developers to close the loop on the week that ended.",
    day: "Sunday",
    time: "18:00",
    audience: "Developers",
    enabled: true,
  },
  {
    id: "sprint_end",
    label: "Sprint completion reminder",
    description: "Heads-up that the sprint is ending and the retrospective is near.",
    day: "Final two days of sprint",
    time: "09:00",
    audience: "Sprint participants",
    enabled: true,
  },
];

const settings: Settings = {
  workspace: {
    defaultSprintDays: 14,
    planningOpensDay: "Sunday",
    planDueDay: "Monday",
    timezone: "Asia/Kuala_Lumpur",
  },
  notificationRules,
  xpRules,
};

const pmUser: User = {
  id: "usr_pm",
  name: "Project Manager",
  email: "pm@ergon.local",
  role: "pm",
  title: "Project manager",
  avatarTone: "mint",
  timezone: "Asia/Kuala_Lumpur",
  notificationPrefs: { inApp: true, emailDigest: false },
};

export function createEmptyData(): AppData {
  return {
    demoNow: DEMO_NOW,
    currentUserId: pmUser.id,
    team: {
      id: "team_default",
      name: "My team",
      description: "",
    },
    users: [{ ...pmUser, notificationPrefs: { ...pmUser.notificationPrefs } }],
    teamMembers: [
      {
        id: "tm_pm",
        teamId: "team_default",
        userId: pmUser.id,
        teamRole: "lead",
        joinedAt: "2027-01-04",
      },
    ],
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
    achievements,
    userAchievements: [],
    teamAchievements,
    xpTransactions: [],
    streaks: [
      {
        userId: pmUser.id,
        planningCount: 0,
        reviewCount: 0,
        bestPlanning: 0,
        bestReview: 0,
      },
    ],
    retrospectives: [],
    activity: [],
    settings,
  };
}
