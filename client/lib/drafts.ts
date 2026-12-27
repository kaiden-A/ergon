import {
  getActiveSprint,
  getCommitmentsForPlan,
  getDevelopers,
  getResponsibilitiesForUser,
  getTeamSprints,
  getTimelinePhases,
} from "@/lib/domain";
import { addDaysISO, dateOnly } from "@/lib/format";
import { isDeveloperRole } from "@/lib/permissions";
import type {
  AppData,
  Role,
  Sprint,
  Task,
  User,
} from "@/lib/types";

// ---------------------------------------------------------------------------
// Team profile
// ---------------------------------------------------------------------------

const TEAM_POOL: { name: string; description: string }[] = [
  {
    name: "Product Engineering Team",
    description:
      "We build and ship the digital tools members use every day, one reviewed sprint at a time.",
  },
  {
    name: "Events Platform Team",
    description:
      "We keep campus events, registrations, and publishing in one dependable place.",
  },
  {
    name: "Membership Experience Team",
    description:
      "We make it easy for members to join, find their community, and stay involved.",
  },
];

export function suggestTeam(existingNames: string[] = []): { name: string; description: string } {
  const used = new Set(existingNames.map((name) => name.trim().toLowerCase()));
  return (
    TEAM_POOL.find((candidate) => !used.has(candidate.name.toLowerCase())) ?? {
      name: `New Team ${existingNames.length + 1}`,
      description:
        "A focused team with its own people, sprints, and board, working toward one clear outcome.",
    }
  );
}

// ---------------------------------------------------------------------------
// Invite member
// ---------------------------------------------------------------------------

export interface InviteDraft {
  name: string;
  email: string;
  title: string;
}

const INVITE_POOL: Record<Role, InviteDraft[]> = {
  developer: [
    { name: "Aisyah Rahman", email: "aisyah.rahman@example.com", title: "Frontend Developer" },
    { name: "Danial Hakim", email: "danial.hakim@example.com", title: "Backend Developer" },
    { name: "Nurin Sofea", email: "nurin.sofea@example.com", title: "Product Designer" },
  ],
  supervisor: [
    { name: "Farah Nadhirah", email: "farah.nadhirah@example.com", title: "Programme Supervisor" },
    { name: "Ziqry Hakim", email: "ziqry.hakim@example.com", title: "Operations Advisor" },
  ],
  lead: [
    { name: "Imran Yusuf", email: "imran.yusuf@example.com", title: "Lead Developer" },
    { name: "Sofia Alias", email: "sofia.alias@example.com", title: "Technical Lead" },
  ],
};

export function suggestInvite(state: AppData, role: Role): InviteDraft {
  const existing = new Set(state.users.map((user) => user.email.toLowerCase()));
  const pool = INVITE_POOL[role];
  const pick = pool.find((candidate) => !existing.has(candidate.email)) ?? pool[0];
  let email = pick.email;
  if (existing.has(email)) {
    const [local, domain] = pick.email.split("@");
    let suffix = 2;
    while (existing.has(`${local}${suffix}@${domain}`)) suffix += 1;
    email = `${local}${suffix}@${domain}`;
  }
  return { ...pick, email };
}

// ---------------------------------------------------------------------------
// Sprint wizard
// ---------------------------------------------------------------------------

const SPRINT_THEMES = [
  "First Working Release",
  "Core Flow",
  "Momentum & Polish",
  "Reliable Handover",
  "Showcase Ready",
];

export interface SprintDetailDraft {
  name: string;
  description: string;
  objectives: { title: string; description: string }[];
}

export function suggestSprintDetails(
  state: AppData,
  activeSprint: Sprint | undefined,
): SprintDetailDraft {
  const nextNumber = getTeamSprints(state).length + 1;
  const theme = SPRINT_THEMES[(nextNumber - 1) % SPRINT_THEMES.length];
  return {
    name: `Sprint ${String(nextNumber).padStart(2, "0")} — ${theme}`,
    description: activeSprint
      ? "Build on the last sprint with one focused improvement the team can show on staging."
      : "Ship one small, reviewed feature that the team can walk through on staging by the end of the sprint.",
    objectives: activeSprint
      ? [
          {
            title: "The next improvement is live on staging",
            description: "A teammate can walk through the change end to end.",
          },
          {
            title: "Handoff notes are current",
            description: "The board and weekly plans tell the story without a verbal briefing.",
          },
        ]
      : [
          {
            title: "The first feature is live on staging",
            description: "A teammate can walk through it end to end without help.",
          },
          {
            title: "The team has one shared source of truth",
            description: "The board, weekly plans, and decisions are current.",
          },
        ],
  };
}

export interface ResponsibilityDraft {
  title: string;
  summary: string;
  expectations: string;
}

const RESPONSIBILITY_FALLBACKS: ResponsibilityDraft[] = [
  {
    title: "Feature delivery",
    summary: "Own the first working slice of the sprint from build to staging.",
    expectations: "A reviewed, working increment that matches the sprint objective.",
  },
  {
    title: "Frontend development",
    summary: "Own the interface from the first component to staging.",
    expectations: "The main flow works on desktop and mobile.",
  },
  {
    title: "Backend and data",
    summary: "Own the API and data path behind the first feature.",
    expectations: "The data path is tested and documented for the team.",
  },
  {
    title: "Quality and release",
    summary: "Own verification, release notes, and the staging handoff.",
    expectations: "The team can demo the sprint without surprises.",
  },
];

export function suggestResponsibility(developer: User, index: number): ResponsibilityDraft {
  const title = developer.title.toLowerCase();
  if (/(front|ui|web|react)/.test(title)) return RESPONSIBILITY_FALLBACKS[1];
  if (/(back|api|data|server|database)/.test(title)) return RESPONSIBILITY_FALLBACKS[2];
  if (/(quality|qa|test|release)/.test(title)) return RESPONSIBILITY_FALLBACKS[3];
  return RESPONSIBILITY_FALLBACKS[index % RESPONSIBILITY_FALLBACKS.length];
}

// ---------------------------------------------------------------------------
// Add task
// ---------------------------------------------------------------------------

export interface TaskDraft {
  title: string;
  description: string;
  assigneeId: string;
  responsibilityId: string;
  objectiveId: string;
  dueDate: string;
}

export function suggestTask(state: AppData): TaskDraft {
  const sprint = getActiveSprint(state);
  const actor = state.users.find((user) => user.id === state.currentUserId);
  const developers = getDevelopers(state);
  const developerWithResponsibility = developers.find(
    (developer) => getResponsibilitiesForUser(state, developer.id, sprint?.id).length > 0,
  );
  const assignee =
    actor && isDeveloperRole(actor.role)
      ? actor
      : (developerWithResponsibility ?? developers[0]);
  const responsibilities = assignee
    ? getResponsibilitiesForUser(state, assignee.id, sprint?.id)
    : [];
  const responsibility = responsibilities[0];
  const objective = sprint?.objectives[0];

  const sprintTasks = sprint
    ? state.tasks.filter((task) => task.sprintId === sprint.id)
    : state.tasks;
  const existingTitles = new Set(sprintTasks.map((task) => task.title.toLowerCase()));
  const titleOptions = responsibility
    ? [
        `Ship the first ${responsibility.title.toLowerCase()} milestone`,
        `Review the ${responsibility.title.toLowerCase()} flow end to end`,
        "Add empty, loading, and error states",
        "Write a short handoff note for the team",
      ]
    : [
        "Build the first working feature",
        "Connect the main user flow end to end",
        "Add empty, loading, and error states",
        "Write a short handoff note for the team",
      ];
  const title =
    titleOptions.find((option) => !existingTitles.has(option.toLowerCase())) ?? titleOptions[0];

  const today = dateOnly(state.demoNow);
  const start = sprint?.startDate ?? today;
  const end = sprint?.endDate ?? addDaysISO(today, 6);
  let dueDate = addDaysISO(today, 2);
  if (dueDate < start) dueDate = start;
  if (dueDate > end) dueDate = end;

  return {
    title,
    description: responsibility
      ? `A small, reviewable step under “${responsibility.title}”. Link evidence in the thread so a reviewer can check it without a meeting.`
      : "A small, reviewable step toward the sprint objective. Add evidence in the thread so a reviewer can check it without a meeting.",
    assigneeId: assignee?.id ?? "",
    responsibilityId: responsibility?.id ?? "",
    objectiveId: objective?.id ?? "",
    dueDate,
  };
}

// ---------------------------------------------------------------------------
// Weekly commitment
// ---------------------------------------------------------------------------

export interface CommitmentDraft {
  title: string;
  expectedOutcome: string;
  description: string;
  effortHours: string;
  responsibilityId: string;
}

export function suggestCommitment(
  state: AppData,
  userId: string,
  sprintId: string,
): CommitmentDraft {
  const responsibilities = getResponsibilitiesForUser(state, userId, sprintId);
  const responsibility = responsibilities[0];
  const activeTask = state.tasks.find(
    (task) =>
      task.sprintId === sprintId && task.assigneeId === userId && task.status !== "done",
  );

  if (activeTask) {
    return {
      title: activeTask.title,
      expectedOutcome: `“${activeTask.title}” is reviewed, working on staging, and linked in the task thread.`,
      description:
        "A focused first step: keep the scope small enough to finish and explain in one sentence.",
      effortHours: "3",
      responsibilityId: responsibility?.id ?? "",
    };
  }

  if (responsibility) {
    return {
      title: `Move ${responsibility.title.toLowerCase()} forward`,
      expectedOutcome: "One visible improvement is merged, reviewed, and ready to show on staging.",
      description:
        "A focused first step: pick the smallest change that makes the responsibility visibly better.",
      effortHours: "3",
      responsibilityId: responsibility.id,
    };
  }

  return {
    title: "Ship the first reviewable increment",
    expectedOutcome: "The increment works on staging and is ready for a teammate to review.",
    description:
      "A focused first step: keep the scope small enough to finish and explain in one sentence.",
    effortHours: "3",
    responsibilityId: "",
  };
}

// ---------------------------------------------------------------------------
// Approval request
// ---------------------------------------------------------------------------

export interface ApprovalDraft {
  title: string;
  description: string;
  reason: string;
  impact: string;
  effort: string;
  relatedTaskId: string;
}

export function suggestApprovalRequest(sourceTask?: Task): ApprovalDraft {
  if (sourceTask) {
    return {
      title: `Time-box a short investigation for ${sourceTask.key}`,
      description: `Related to ${sourceTask.key} — ${sourceTask.title}. Allow a small, time-boxed spike so the next step is based on evidence rather than guesswork.`,
      reason:
        "The task has a technical unknown that could change the estimate. A short investigation keeps the sprint honest before more work is committed.",
      impact:
        "Up to half a sprint day. The task may be re-scoped once the team sees the findings, but nothing else in the sprint changes.",
      effort: "4–6 hours",
      relatedTaskId: sourceTask.id,
    };
  }

  return {
    title: "Add a small staging analytics view",
    description:
      "Add a lightweight events view on staging so the team can see whether the first feature is being used, without changing the public interface.",
    reason:
      "Tests show that the flow runs, but not whether real users understand it. A small events view gives us evidence before we commit to a full dashboard.",
    impact:
      "About half a sprint day of work. It does not change the public interface and can be removed after the sprint if it is not useful.",
    effort: "6–8 hours",
    relatedTaskId: "",
  };
}

// ---------------------------------------------------------------------------
// Weekly reflection
// ---------------------------------------------------------------------------

export interface WeeklyReviewDraft {
  accomplished: string;
  prevented: string;
  improve: string;
}

export function suggestWeeklyReview(
  state: AppData,
  planId: string | undefined,
  nextWeekLabel?: string,
): WeeklyReviewDraft {
  const commitments = getCommitmentsForPlan(state, planId);
  const first = commitments[0];
  const nextWeek = nextWeekLabel ? ` I will carry the unfinished items into ${nextWeekLabel} with a smaller first step.` : "";
  return {
    accomplished: first
      ? `Moved ${commitments.length === 1 ? "one commitment" : `${commitments.length} commitments`} forward, starting with “${first.title}”. The work is documented on the board and ready for the next pass.`
      : "Kept the sprint objective in view and documented the week's progress on the board.",
    prevented:
      `Some work took longer than expected because the week filled up faster than planned.${nextWeek}`,
    improve:
      "Pick one outcome first, finish it before starting the next, and ask for a review while there is still time to adjust.",
  };
}

export const REVIEW_ROW_NOTE =
  "Took longer than expected — competing priorities used the buffer. Carrying a smaller first step into next week.";

// ---------------------------------------------------------------------------
// Timeline phase
// ---------------------------------------------------------------------------

const TIMELINE_PHASE_POOL = [
  {
    title: "Phase 1 · Foundation",
    description:
      "Agree the problem, map the current workflow, and ship the shared groundwork the rest of the roadmap depends on.",
  },
  {
    title: "Phase 2 · Core Build",
    description:
      "Build the main experience end to end and put a reviewable version on staging every week.",
  },
  {
    title: "Phase 3 · Launch & Handover",
    description:
      "Pilot with real users, fix the sharp edges, document the handover, and launch with the team ready to support it.",
  },
  {
    title: "Phase 4 · Review & Next Bets",
    description:
      "Measure what changed, close the loop with the team, and choose the next six-month direction from evidence.",
  },
];

export interface TimelinePhaseDraft {
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  highlighted: boolean;
  notifyOnStart: boolean;
}

export function suggestTimelinePhase(
  state: AppData,
  teamId?: string | null,
): TimelinePhaseDraft {
  const phases = getTimelinePhases(state, teamId ?? undefined);
  const used = new Set(phases.map((phase) => phase.title.toLowerCase()));
  const template =
    TIMELINE_PHASE_POOL.find((item) => !used.has(item.title.toLowerCase())) ?? {
      title: `Phase ${phases.length + 1} · Next milestone`,
      description:
        "A clear next slice of work with a reviewable outcome by the end of the phase.",
    };
  const latestEnd = phases
    .map((phase) => phase.endDate)
    .sort()
    .at(-1);
  const startDate = latestEnd
    ? addDaysISO(latestEnd, 1)
    : dateOnly(state.demoNow);
  return {
    ...template,
    startDate,
    endDate: addDaysISO(startDate, 55),
    highlighted: false,
    notifyOnStart: true,
  };
}

// ---------------------------------------------------------------------------
// Retrospective
// ---------------------------------------------------------------------------

export interface RetroDraft {
  summary: string;
  worked: string;
  didnt: string;
  experiments: string;
}

export function suggestRetro(sprint: Sprint): RetroDraft {
  return {
    summary: `${sprint.code} moved the team forward. The clearest wins were the first working slice and earlier conversations about blockers; the main drag was leaving handoffs until the end.`,
    worked: [
      "Weekly planning kept the priority clear",
      "Small, reviewed changes reached staging early",
      "Blockers were raised while there was still time to help",
    ].join("\n"),
    didnt: [
      "A dependency landed later than expected",
      "Handoffs were written at the end instead of as work finished",
      "Too many open tasks competed for the same days",
    ].join("\n"),
    experiments: [
      "Write handoff notes as soon as a task reaches review",
      "Timebox architecture decisions to one working day",
      "Keep each developer to three active tasks at a time",
    ].join("\n"),
  };
}
