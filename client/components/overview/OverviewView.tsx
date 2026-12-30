"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  NotebookPen,
  ShieldCheck,
  Users,
} from "lucide-react";
import { ActivityFeed } from "@/components/common/ActivityFeed";
import { PageHeader } from "@/components/common/PageHeader";
import { ParticipationList } from "@/components/common/ParticipationList";
import { WeekRhythm } from "@/components/common/WeekRhythm";
import { PlanStatusPill } from "@/components/common/Meta";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Progress, RingProgress } from "@/components/ui/progress";
import {
  getActiveSprint,
  getActiveTeam,
  getCommitmentsForPlan,
  getCurrentUser,
  getCurrentWeek,
  getCurrentWeekPlanBundle,
  getLevelInfo,
  getObjectiveRows,
  getOpenBlockers,
  getPendingPlanReviews,
  getPlanParticipation,
  getPreviousWeek,
  getReviewParticipation,
  getReviewablePlan,
  getSprintDaysLeft,
  getSprintProgress,
  getSprintWeeks,
  getStreak,
  getTeamSprintIds,
  getTeamSprints,
  getTeamUsers,
  getUser,
  getUserAchievements,
  getXpTotal,
} from "@/lib/domain";
import {
  ROLE_LABELS,
  TASK_STATUS_META,
  dateOnly,
  firstName,
  fmtDate,
  formatDateRange,
  humanList,
  relativeTime,
} from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { ObjectiveRow } from "@/lib/domain";
import type { Sprint } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

export function OverviewView() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  if (user.role === "supervisor") return <SupervisorOverview />;
  if (user.role === "lead") return <LeadOverview />;
  return <DeveloperOverview />;
}

// ---------------------------------------------------------------------------
// Shared pieces
// ---------------------------------------------------------------------------

function SprintSummary({
  sprint,
  right,
}: {
  sprint: Sprint;
  right?: React.ReactNode;
}) {
  const state = useAppStore();
  const rows = getObjectiveRows(state, sprint);
  const progress = getSprintProgress(state, sprint);
  const daysLeft = getSprintDaysLeft(sprint, state.demoNow);
  const delivered = rows.filter((row) => row.status === "done").length;

  return (
    <GlassPanel as="section" className="p-4 sm:p-5" aria-label="Current sprint">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-faint">
            <span className="font-medium text-mint">{sprint.code}</span>
            <span aria-hidden="true">·</span>
            <span>{formatDateRange(sprint.startDate, sprint.endDate)}</span>
            <span aria-hidden="true">·</span>
            <span>{daysLeft === 0 ? "Closes today" : `${daysLeft} days left`}</span>
          </div>
          <h2 className="serif-accent mt-1.5 text-[25px] leading-[1.1] text-ink sm:text-[28px]">
            {sprint.name}
          </h2>
          <div className="mt-4 flex max-w-md items-center gap-3">
            <Progress
              value={progress}
              tone="mint"
              size="md"
              className="flex-1"
              label={`${sprint.code} progress`}
            />
            <span className="w-8 text-right font-mono text-[11px] tabular-nums text-muted">
              {progress}%
            </span>
          </div>

          <details className="group mt-3">
            <summary className="inline-flex cursor-pointer list-none items-center gap-1.5 rounded-md text-xs text-muted transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 [&::-webkit-details-marker]:hidden">
              Objectives
              <span className="text-faint">
                {delivered} of {rows.length} delivered
              </span>
              <ChevronRight
                className="size-3.5 text-faint transition-transform group-open:rotate-90"
                aria-hidden="true"
              />
            </summary>
            <ul className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {rows.map((row) => (
                <CompactObjective key={row.objective.id} row={row} />
              ))}
            </ul>
          </details>
        </div>

        {right ? (
          <div className="shrink-0 border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            {right}
          </div>
        ) : null}
      </div>
    </GlassPanel>
  );
}

function CompactObjective({ row }: { row: ObjectiveRow }) {
  const tone =
    row.status === "done"
      ? "bg-mint"
      : row.status === "at_risk"
        ? "bg-coral"
        : row.status === "on_track"
          ? "bg-info"
          : "bg-amber";
  return (
    <li className="min-w-0">
      <div className="flex items-start justify-between gap-3">
        <p className="truncate text-xs text-muted" title={row.objective.title}>
          {row.objective.title}
        </p>
        <span className="shrink-0 font-mono text-[10px] tabular-nums text-faint">
          {row.progress}%
        </span>
      </div>
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-tint/[0.07]">
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${row.progress}%` }} />
      </div>
    </li>
  );
}

function ActivityPanel({ title = "Activity", limit = 7 }: { title?: string; limit?: number }) {
  return (
    <GlassPanel as="section" className="p-4 sm:p-5" aria-label={title}>
      <h2 className="text-sm font-medium text-ink">{title}</h2>
      <ActivityFeed limit={limit} className="mt-2" />
    </GlassPanel>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-faint">{label}</p>
      <p className="mt-1 text-[22px] font-medium leading-none tracking-[-0.02em] text-ink">
        {value}
      </p>
      {hint ? <p className="mt-1.5 text-[11px] leading-snug text-faint">{hint}</p> : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Developer
// ---------------------------------------------------------------------------

function DeveloperOverview() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  if (!sprint) return <NoSprintOverview />;

  const week = getCurrentWeek(sprint, state.demoNow);
  const bundle = week ? getCurrentWeekPlanBundle(state, user.id, sprint) : undefined;
  const reviewable = getReviewablePlan(state, user.id, sprint.id);
  const pendingReflection =
    reviewable && reviewable.review?.status !== "submitted" ? reviewable : undefined;
  const editable = bundle
    ? ["draft", "not_started", "changes_requested"].includes(bundle.status)
    : false;

  const focusTasks = state.tasks
    .filter(
      (task) =>
        task.assigneeId === user.id &&
        task.sprintId === sprint.id &&
        ["in_progress", "in_review", "todo"].includes(task.status),
    )
    .sort((a, b) => {
      const order = { in_progress: 0, in_review: 1, todo: 2, backlog: 3, done: 4 };
      return order[a.status] - order[b.status];
    })
    .slice(0, 4);

  const xp = getXpTotal(state, user.id);
  const level = getLevelInfo(xp);
  const streak = getStreak(state, user.id);
  const earnedBadges = getUserAchievements(state, user.id).filter(
    (badge) => badge.earnedAt,
  ).length;
  const daysLeft = getSprintDaysLeft(sprint, state.demoNow);
  const planHref = bundle?.week ? `/planning?week=${bundle.week.weekStart}` : "/planning";
  const actionLabel =
    bundle?.status === "changes_requested"
      ? "Revise plan"
      : bundle?.status === "draft" && editable
        ? "Continue planning"
        : "Open planning";

  return (
    <>
      <PageHeader
        eyebrow={fmtDate(state.demoNow, "EEEE d MMMM")}
        title={`Good morning, ${firstName(user.name)}.`}
        description={
          daysLeft === 0
            ? `${sprint.code} closes today. Keep the final day focused.`
            : `${sprint.code} ends in ${daysLeft} days. Here's what matters today.`
        }
        actions={
          <Link href={planHref} className={buttonVariants({ variant: "primary" })}>
            {actionLabel}
            <ArrowRight aria-hidden="true" />
          </Link>
        }
      />

      <SprintSummary
        sprint={sprint}
        right={
          <div className="flex items-center gap-4 lg:w-[268px]">
            <RingProgress
              value={level.progress}
              size={64}
              stroke={4}
              tone="mint"
              label={`Level ${level.level}`}
            >
              <span className="font-serif text-[24px] leading-none text-ink">
                {level.level}
              </span>
            </RingProgress>
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink">
                Level {level.level} · {level.title}
              </p>
              <p className="mt-1 text-xs text-muted">
                {xp.toLocaleString()} XP
                {level.nextThreshold ? ` · ${level.xpToNext} to next` : " · top level"}
              </p>
              <p className="mt-1 text-[11px] text-faint">
                {streak.planningCount}-week plan streak · {earnedBadges} badge
                {earnedBadges === 1 ? "" : "s"}
              </p>
            </div>
          </div>
        }
      />

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          {bundle && week ? (
            <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="this-week-title">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="this-week-title" className="text-sm font-medium text-ink">
                  This week
                </h2>
                <PlanStatusPill status={bundle.status} />
              </div>
              <p className="mt-2 text-[14px] leading-snug text-ink">
                {bundle.plan?.weeklyFocus?.trim() || "What do you intend to finish this week?"}
              </p>

              <WeekRhythm
                start={week.weekStart}
                end={week.weekEnd}
                today={dateOnly(state.demoNow)}
                className="mt-4"
                items={bundle.commitments.map((commitment) => ({
                  date: commitment.scheduledDate,
                  title: commitment.title,
                  completed: commitment.completed,
                  outcome: commitment.reviewOutcome,
                }))}
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
                <span>
                  {bundle.commitments.length === 0
                    ? "No commitments yet."
                    : `${bundle.commitments.length} commitment${bundle.commitments.length === 1 ? "" : "s"} · about ${bundle.commitments.reduce((sum, item) => sum + (item.effortHours ?? 0), 0)}h planned`}
                </span>
                <Link
                  href={planHref}
                  className="rounded-md font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  {editable ? "Edit plan" : "View plan"}
                </Link>
              </div>

              {pendingReflection ? (
                <Link
                  href="/planning?review=1"
                  className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3.5 text-xs transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  <span className="inline-flex items-center gap-2 text-muted">
                    <NotebookPen className="size-3.5 text-violet" aria-hidden="true" />
                    {pendingReflection.week?.label ?? "Last week"}&apos;s reflection is{" "}
                    {pendingReflection.review?.status === "draft" ? "still a draft" : "open"}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 font-medium text-violet">
                    {pendingReflection.review?.status === "draft" ? "Finish" : "Reflect"}
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </span>
                </Link>
              ) : null}
            </GlassPanel>
          ) : null}

          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="focus-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="focus-title" className="text-sm font-medium text-ink">
                Focus
              </h2>
              <Link
                href="/my-tasks"
                className="rounded-md text-xs font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                All tasks
              </Link>
            </div>

            {focusTasks.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Nothing is in motion yet. Pick something up from the board when you&apos;re ready.
              </p>
            ) : (
              <ul className="mt-1.5">
                {focusTasks.map((task) => {
                  const blocked = state.blockers.some(
                    (blocker) => blocker.taskId === task.id && blocker.status === "open",
                  );
                  return (
                    <li key={task.id} className="border-t border-line first:border-t-0">
                      <Link
                        href={`/board?task=${task.id}`}
                        className="group flex items-center gap-3 py-3 focus-visible:outline-none"
                      >
                        <span
                          className={cn(
                            "size-1.5 shrink-0 rounded-full",
                            TASK_STATUS_META[task.status].dot,
                          )}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-ink">
                            {task.title}
                          </span>
                          <span className="mt-0.5 block text-[11.5px] text-faint">
                            {TASK_STATUS_META[task.status].label}
                            {task.dueDate ? ` · Due ${fmtDate(task.dueDate, "EEE d MMM")}` : ""}
                            {blocked ? " · Blocked" : ""}
                          </span>
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-faint transition-colors group-hover:text-mint"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassPanel>
        </div>

        <div className="xl:col-span-4">
          <ActivityPanel limit={7} />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Supervisor
// ---------------------------------------------------------------------------

function SupervisorOverview() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  if (!sprint) return <NoSprintOverview />;

  const week = getCurrentWeek(sprint, state.demoNow);
  const previousWeek = week ? getPreviousWeek(sprint, week.weekStart) : undefined;
  const planQueue = getPendingPlanReviews(state, sprint);
  const teamSprintIds = getTeamSprintIds(state, sprint.teamId);
  const pendingApprovals = state.approvals.filter(
    (approval) => approval.status === "pending" && teamSprintIds.has(approval.sprintId),
  );
  const openBlockers = getOpenBlockers(state, sprint.id);
  const planPart = week ? getPlanParticipation(state, sprint.id, week.weekStart) : undefined;
  const reviewPart = previousWeek
    ? getReviewParticipation(state, sprint.id, previousWeek.weekStart)
    : undefined;

  const attention: string[] = [];
  if (planQueue.length) {
    attention.push(`${planQueue.length} plan${planQueue.length === 1 ? "" : "s"} to review`);
  }
  if (pendingApprovals.length) {
    attention.push(
      `${pendingApprovals.length} approval request${pendingApprovals.length === 1 ? "" : "s"}`,
    );
  }
  const totalWaiting = planQueue.length + pendingApprovals.length;

  return (
    <>
      <PageHeader
        eyebrow={fmtDate(state.demoNow, "EEEE d MMMM")}
        title={`Good morning, ${firstName(user.name)}.`}
        description={
          attention.length > 0
            ? `${humanList(attention)} ${attention.length === 1 ? "needs" : "need"} your decision.`
            : "No approvals are waiting on you right now."
        }
        actions={
          <Link href="/approvals?tab=plans" className={buttonVariants({ variant: "primary" })}>
            Review queue
            <ArrowRight aria-hidden="true" />
          </Link>
        }
      />

      <SprintSummary
        sprint={sprint}
        right={
          <div className="grid grid-cols-2 gap-x-8 gap-y-4 lg:w-[248px]">
            <Stat
              label="Plans in"
              value={`${planPart?.submitted ?? 0}/${planPart?.total ?? 0}`}
              hint={week ? `${week.label} plans` : "This week"}
            />
            <Stat
              label="Reflections in"
              value={`${reviewPart?.submitted ?? 0}/${reviewPart?.total ?? 0}`}
              hint={previousWeek ? `${previousWeek.label}` : "Last week"}
            />
            <Stat label="Waiting on review" value={`${planQueue.length}`} />
            <Stat
              label="Open blockers"
              value={`${openBlockers.length}`}
              hint={openBlockers.length > 0 ? "Visible in Insights" : "Runway clear"}
            />
          </div>
        }
      />

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="waiting-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="waiting-title" className="text-sm font-medium text-ink">
                Waiting on you
              </h2>
              <span className="text-xs text-faint">
                {totalWaiting === 0 ? "Queue clear" : `${totalWaiting} item${totalWaiting === 1 ? "" : "s"}`}
              </span>
            </div>

            {totalWaiting === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Nothing needs a decision right now. Submitted plans and approval requests will
                appear here when the team sends them.
              </p>
            ) : (
              <ul className="mt-1.5">
                {planQueue.map((plan) => {
                  const developer = getUser(state, plan.userId);
                  const count = getCommitmentsForPlan(state, plan.id).length;
                  const weekLabel =
                    getSprintWeeks(sprint).find((item) => item.weekStart === plan.weekStart)
                      ?.label ?? "Weekly";
                  return (
                    <WaitingRow
                      key={plan.id}
                      icon={CalendarDays}
                      tone="info"
                      title={`${developer?.name ?? "A developer"} · ${weekLabel} plan`}
                      meta={`${count} commitment${count === 1 ? "" : "s"} · submitted ${plan.submittedAt ? relativeTime(plan.submittedAt, state.demoNow) : "today"}`}
                      href={`/approvals?tab=plans&id=${plan.id}`}
                      action="Review"
                      primary
                    />
                  );
                })}
                {pendingApprovals.map((approval) => (
                  <WaitingRow
                    key={approval.id}
                    icon={ShieldCheck}
                    tone="amber"
                    title={approval.title}
                    meta={`${getUser(state, approval.requesterId)?.name ?? "Developer"} · ${approval.effort} · ${relativeTime(approval.submittedAt, state.demoNow)}`}
                    href={`/approvals?tab=requests&id=${approval.id}`}
                    action="Decide"
                    primary={planQueue.length === 0}
                  />
                ))}
              </ul>
            )}
          </GlassPanel>

          {week ? (
            <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="participation-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="participation-title" className="text-sm font-medium text-ink">
                  Planning this week
                </h2>
                <Link
                  href="/insights"
                  className="rounded-md text-xs font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  Team insights
                </Link>
              </div>
              <ParticipationList
                className="mt-3"
                sprintId={sprint.id}
                weekStart={week.weekStart}
                reviewWeekStart={previousWeek?.weekStart}
              />
            </GlassPanel>
          ) : null}
        </div>

        <div className="xl:col-span-4">
          <ActivityPanel limit={8} />
        </div>
      </div>
    </>
  );
}

function WaitingRow({
  icon: Icon,
  tone,
  title,
  meta,
  href,
  action,
  primary,
}: {
  icon: typeof CalendarDays;
  tone: "info" | "amber" | "coral";
  title: string;
  meta: string;
  href: string;
  action: string;
  primary?: boolean;
}) {
  const toneClass =
    tone === "info"
      ? "text-info"
      : tone === "amber"
        ? "text-amber"
        : "text-coral";
  return (
    <li className="flex flex-col gap-3 border-t border-line py-3.5 first:border-t-0 sm:flex-row sm:items-start">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <Icon className={cn("mt-0.5 size-4 shrink-0", toneClass)} aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-[13px] font-medium leading-snug text-ink">{title}</p>
          <p className="mt-1 line-clamp-1 text-xs leading-relaxed text-muted">{meta}</p>
        </div>
      </div>
      <Link
        href={href}
        className={cn(
          buttonVariants({ variant: primary ? "primary" : "secondary", size: "sm" }),
          "shrink-0",
        )}
      >
        {action}
      </Link>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Lead developer
// ---------------------------------------------------------------------------

function LeadOverview() {
  const state = useAppStore();
  const activeTeam = getActiveTeam(state);
  const teamSprints = getTeamSprints(state);
  const sprint = getActiveSprint(state);
  const teamUsers = getTeamUsers(state);
  const developers = teamUsers.filter((member) => member.role === "developer").length;
  const supervisors = teamUsers.filter((member) => member.role === "supervisor").length;
  const leadDevelopers = teamUsers.filter((member) => member.role === "lead").length;
  const hasTeamProfile = Boolean(activeTeam);
  const hasPeople = supervisors > 0 && developers > 0;
  const rulesOn = state.settings.notificationRules.filter((rule) => rule.enabled).length;
  const xpOn = state.settings.xpRules.filter((rule) => rule.enabled).length;
  const daysLeft = sprint ? getSprintDaysLeft(sprint, state.demoNow) : 0;
  const planQueue = sprint ? getPendingPlanReviews(state, sprint) : [];
  const teamSprintIds = getTeamSprintIds(state);
  const pendingApprovals = state.approvals.filter(
    (approval) => approval.status === "pending" && teamSprintIds.has(approval.sprintId),
  );
  const waitingTotal = planQueue.length + pendingApprovals.length;
  const openBlockers = sprint ? getOpenBlockers(state, sprint.id) : [];
  const sprintWeeks = sprint ? getSprintWeeks(sprint) : [];

  const primaryHref = sprint
    ? "/board"
    : !hasTeamProfile || !hasPeople
      ? "/settings?tab=team"
      : "/board?newSprint=1";
  const primaryLabel = sprint
    ? "Open board"
    : !hasTeamProfile
      ? "Create your team"
      : !hasPeople
        ? "Invite your team"
        : "New sprint";

  return (
    <>
      <PageHeader
        eyebrow={fmtDate(state.demoNow, "EEEE d MMMM")}
        title="Delivery overview"
        description={
          sprint
            ? `${sprint.code} is in motion. Keep the board clear, do your own work, and review team plans when they land.`
            : !hasTeamProfile
              ? "Start by creating your team. As lead developer you run setup and the board, and still plan and build your own work."
              : "You lead the workspace and the board, and still own your own plans and tasks. You and your supervisor can review team plans."
        }
        actions={
          <>
            {sprint ? (
              <Link
                href="/planning"
                className={buttonVariants({ variant: "secondary" })}
              >
                My planning
              </Link>
            ) : null}
            <Link href={primaryHref} className={buttonVariants({ variant: "primary" })}>
              {primaryLabel}
              <ArrowRight aria-hidden="true" />
            </Link>
          </>
        }
      />

      {teamSprints.length === 0 ? <EmptyWorkspaceGuide /> : null}

      <GlassPanel as="section" className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x" aria-label="Workspace summary">
        <div className="p-4 sm:p-5">
          <Stat
            label="Team members"
            value={`${teamUsers.length}`}
            hint={`${developers} developer${developers === 1 ? "" : "s"} · ${supervisors} supervisor${supervisors === 1 ? "" : "s"} · ${leadDevelopers} lead`}
          />
        </div>
        <div className="border-l border-line p-4 sm:border-l-0 sm:p-5">
          <Stat
            label="Active sprint"
            value={sprint ? `${getSprintProgress(state, sprint)}%` : "—"}
            hint={
              sprint
                ? sprint.status === "active"
                  ? `${sprint.code} · ${daysLeft === 0 ? "Closes today" : `${daysLeft} days left`}`
                  : `${sprint.code} · Completed`
                : "No active sprint"
            }
          />
        </div>
        <div className="border-t border-line p-4 sm:border-t-0 sm:p-5">
          <Stat
            label="Awaiting review"
            value={`${waitingTotal}`}
            hint={waitingTotal > 0 ? "Plans and requests in the queue" : "Nothing waiting"}
          />
        </div>
        <div className="border-l border-t border-line p-4 sm:border-l-0 sm:border-t-0 sm:p-5">
          <Stat
            label="Open blockers"
            value={`${openBlockers.length}`}
            hint={openBlockers.length > 0 ? "Needs unblocking" : "Runway clear"}
          />
        </div>
      </GlassPanel>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-7">
          {sprint ? (
            <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="supervisor-queue-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="supervisor-queue-title" className="text-sm font-medium text-ink">
                  Review queue
                </h2>
                <span className="text-xs text-faint">
                  {waitingTotal === 0 ? "Queue clear" : `${waitingTotal} waiting`}
                </span>
              </div>
              {waitingTotal === 0 ? (
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  Nothing is waiting for a decision. Submitted plans and approval requests will
                  appear here while your supervisor reviews them.
                </p>
              ) : (
                <ul className="mt-1.5">
                  {planQueue.map((plan) => {
                    const developer = getUser(state, plan.userId);
                    const weekLabel =
                      sprintWeeks.find((item) => item.weekStart === plan.weekStart)?.label ??
                      "Weekly";
                    return (
                      <li
                        key={plan.id}
                        className="flex items-start gap-3 border-t border-line py-3 first:border-t-0"
                      >
                        <CalendarDays className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-medium leading-snug text-ink">
                            {developer?.name ?? "Developer"} · {weekLabel} plan
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            Submitted {plan.submittedAt ? relativeTime(plan.submittedAt, state.demoNow) : "recently"}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-amber">
                          Awaiting review
                        </span>
                      </li>
                    );
                  })}
                  {pendingApprovals.map((approval) => (
                    <li
                      key={approval.id}
                      className="flex items-start gap-3 border-t border-line py-3 first:border-t-0"
                    >
                      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium leading-snug text-ink">
                          {approval.title}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          {getUser(state, approval.requesterId)?.name ?? "Developer"} ·{" "}
                          {relativeTime(approval.submittedAt, state.demoNow)}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.08em] text-amber">
                        Pending
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-3 border-t border-line pt-3 text-[11px] leading-relaxed text-faint">
                Lead developers and supervisors can review team plans and approval requests.
                Nobody can approve their own. Decisions appear in Insights and on the board.
              </p>
            </GlassPanel>
          ) : null}

          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="people-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="people-title" className="text-sm font-medium text-ink">
                People
              </h2>
              <Link
                href="/settings?tab=team"
                className="rounded-md text-xs font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                {hasTeamProfile ? "Manage" : "Create team"}
              </Link>
            </div>
            {teamUsers.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-muted">
                No team yet. Create your team, then invite a supervisor and at least one
                developer.{" "}
                <Link
                  href="/settings?tab=team"
                  className="font-medium text-mint underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  Create your team
                </Link>
              </p>
            ) : (
            <ul className="mt-1">
              {teamUsers.map((member) => (
                <li key={member.id} className="border-t border-line first:border-t-0">
                  <Link
                    href={`/team/${member.id}`}
                    className="group flex items-center gap-3 py-3 focus-visible:outline-none"
                  >
                    <Avatar name={member.name} tone={member.avatarTone} size="sm" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink">
                        {member.name}
                      </span>
                      <span className="mt-0.5 block truncate text-[11.5px] text-faint">
                        {member.title}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-muted">
                      {ROLE_LABELS[member.role]}
                    </span>
                    <ChevronRight
                      className="size-3.5 shrink-0 text-faint transition-colors group-hover:text-mint"
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
            )}
          </GlassPanel>
        </div>

        <div className="space-y-4 xl:col-span-5">
          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="rules-title">
            <h2 id="rules-title" className="text-sm font-medium text-ink">
              Workspace rules
            </h2>
            <div className="mt-1">
              <RuleRow href="/settings?tab=notifications" label="Reminder schedule" value={`${rulesOn} of ${state.settings.notificationRules.length} on`} />
              <RuleRow href="/settings?tab=gamification" label="XP rules" value={`${xpOn} of ${state.settings.xpRules.length} on`} />
              <RuleRow href="/settings?tab=sprints" label="Sprint defaults" value={`${state.settings.workspace.defaultSprintDays} days`} />
              <RuleRow href="/settings?tab=roles" label="Roles & permissions" value="3 roles" />
            </div>
          </GlassPanel>

          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="role-split-title">
            <h2 id="role-split-title" className="text-sm font-medium text-ink">
              How the roles split
            </h2>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-muted">
              <li>
                <span className="font-medium text-ink">Lead developer (you):</span> workspace
                setup, people, sprints, the board, your own plans and tasks, and reviews of
                teammates&apos; work.
              </li>
              <li>
                <span className="font-medium text-ink">Supervisor:</span> reviews plans and
                decides approval requests alongside the lead developer.
              </li>
              <li>
                <span className="font-medium text-ink">Developers:</span> plan the week, own
                tasks, raise requests, and deliver.
              </li>
            </ul>
          </GlassPanel>
        </div>
      </div>
    </>
  );
}

function EmptyWorkspaceGuide() {
  const state = useAppStore();
  const activeTeam = getActiveTeam(state);
  const teamSprints = getTeamSprints(state);
  const teamUsers = getTeamUsers(state);
  const supervisors = teamUsers.filter((member) => member.role === "supervisor").length;
  const developers = teamUsers.filter((member) => member.role === "developer").length;
  const hasTeamProfile = Boolean(activeTeam);
  const hasPeople = supervisors > 0 && developers > 0;
  const steps = [
    {
      title: "Create your team",
      description:
        "Give the team a name and a one-line purpose. You become its lead developer.",
      done: hasTeamProfile,
      href: "/settings?tab=team",
      action: hasTeamProfile ? "Team settings" : "Create team",
    },
    {
      title: "Invite your people",
      description: hasTeamProfile
        ? "Add a supervisor to review and approve, and at least one developer to own the work."
        : "Create the team first; invitations open as soon as it exists.",
      done: hasPeople,
      href: hasTeamProfile ? "/settings?tab=team" : null,
      action: "Invite people",
    },
    {
      title: "Create the first sprint",
      description: hasPeople
        ? "As lead developer, define the outcomes, dates, and each developer's responsibility."
        : "Create the team and invite a developer first; a sprint needs at least one owner.",
      done: teamSprints.length > 0,
      href: hasPeople ? "/board?newSprint=1" : null,
      action: "Create first sprint",
    },
  ] as const;

  return (
    <GlassPanel as="section" className="mb-4 p-4 sm:p-5" aria-labelledby="setup-title">
      <p className="eyebrow text-mint">Get started</p>
      <h2 id="setup-title" className="mt-1 text-sm font-medium text-ink">
        Your workspace is empty
      </h2>
      <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
        Three steps to active delivery: create the team, invite your people, then shape the first
        sprint. Nothing is pre-filled — everything starts with you.
      </p>
      <ol className="mt-4 grid gap-3 md:grid-cols-3">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className={cn(
              "flex flex-col rounded-xl border p-3.5",
              step.done ? "border-mint/25 bg-mint/[0.04]" : "border-line bg-tint/[0.025]",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "inline-flex size-6 items-center justify-center rounded-full text-[11px] font-medium",
                  step.done
                    ? "bg-mint text-accent-contrast"
                    : "border border-line text-muted",
                )}
              >
                {step.done ? <CheckCircle2 className="size-3.5" aria-hidden="true" /> : index + 1}
              </span>
              <span className="text-[11px] text-faint">{step.done ? "Ready" : "To do"}</span>
            </div>
            <h3 className="mt-3 text-[13px] font-medium text-ink">{step.title}</h3>
            <p className="mt-1 flex-1 text-xs leading-relaxed text-muted">{step.description}</p>
            {step.href && step.action ? (
              <Link
                href={step.href}
                className="mt-3 inline-flex items-center gap-1 self-start rounded-md text-xs font-medium text-mint transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                {step.action}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </li>
        ))}
      </ol>
    </GlassPanel>
  );
}

function RuleRow({
  href,
  label,
  value,
}: {
  href: string;
  label: string;
  value: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-3 border-t border-line py-3 text-xs first:border-t-0 focus-visible:outline-none"
    >
      <span className="font-medium text-ink">{label}</span>
      <span className="inline-flex items-center gap-1.5 text-faint">
        {value}
        <ChevronRight
          className="size-3.5 transition-colors group-hover:text-mint"
          aria-hidden="true"
        />
      </span>
    </Link>
  );
}

function NoSprintOverview() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const isSupervisor = user.role === "supervisor";
  return (
    <>
      <PageHeader
        eyebrow="Overview"
        title={`Hello, ${firstName(user.name)}.`}
        description={
          isSupervisor
            ? "No sprint yet. Your lead developer is still setting up the first one."
            : "No sprint yet. Your lead developer hasn't opened the first one."
        }
      />
      <GlassPanel className="grid gap-4 p-5 sm:grid-cols-[auto_minmax(0,1fr)] sm:items-start">
        <span className="inline-flex size-10 items-center justify-center rounded-full border border-line text-muted">
          <Users className="size-4" aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-sm font-medium text-ink">
            {isSupervisor ? "Your first review queue is coming" : "Your first sprint is coming"}
          </h2>
          <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-muted">
            {isSupervisor
              ? "Your lead developer sets the sprint outcomes and assigns responsibilities. When developers submit weekly plans, they will appear here for your review, alongside any approval requests."
              : "When your lead developer creates the first sprint and assigns your responsibility, it will appear here. Until then, you can update your profile and notification preferences."}
          </p>
          {isSupervisor ? (
            <p className="mt-3 text-xs text-faint">
              Review plans → decide approval requests → follow team insights.
            </p>
          ) : (
            <Link
              href="/settings"
              className="mt-3 inline-flex items-center gap-1 rounded-md text-xs font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
            >
              Open settings
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>
      </GlassPanel>
    </>
  );
}
