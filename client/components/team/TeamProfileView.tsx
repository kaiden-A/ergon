"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flag,
  GitCommitHorizontal,
  Lightbulb,
  ListChecks,
  Mail,
  NotebookPen,
  ShieldCheck,
  Target,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { PageHeader, SectionHeader } from "@/components/common/PageHeader";
import {
  PriorityBadge,
  TaskStatusPill,
} from "@/components/common/Meta";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress, RingProgress } from "@/components/ui/progress";
import {
  getActiveSprint,
  getActiveTeam,
  getCurrentUser,
  getLevelInfo,
  getOpenBlockers,
  getResponsibilitiesForUser,
  getSprintProgress,
  getStreak,
  getTasksForUser,
  getTeamSprints,
  getTeamUsers,
  getUser,
  getUserAchievements,
  getXpTotal,
} from "@/lib/domain";
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  TASK_STATUS_META,
  TONE_CHIP,
  dateOnly,
  fmtDate,
  formatDateRange,
  relativeTime,
} from "@/lib/format";
import { isDeveloperRole } from "@/lib/permissions";
import { PERMISSION_MATRIX } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { GoalTone } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

const BADGE_ICONS: Record<string, LucideIcon> = {
  "git-commit": GitCommitHorizontal,
  "calendar-check": CalendarCheck,
  flag: Flag,
  wrench: Wrench,
  lightbulb: Lightbulb,
  users: Users,
};

export function TeamProfileView({ userId }: { userId: string }) {
  const state = useAppStore();
  const viewer = getCurrentUser(state);
  const target = getUser(state, userId);
  const activeTeam = getActiveTeam(state);
  const activeSprint = getActiveSprint(state);
  const teamUsers = getTeamUsers(state);
  const membership = state.teamMembers.find(
    (member) =>
      member.userId === userId && member.teamId === state.activeTeamId,
  );

  const backHref =
    viewer.id === target?.id && isDeveloperRole(viewer.role)
      ? "/"
      : isDeveloperRole(viewer.role)
        ? "/achievements"
        : "/insights";
  const backLabel =
    viewer.id === target?.id && isDeveloperRole(viewer.role)
      ? "Back to overview"
      : isDeveloperRole(viewer.role)
        ? "Back to achievements"
        : "Back to team insights";

  if (!target) {
    return (
      <>
        <PageHeader
          eyebrow="Team profile"
          title="We couldn't find that teammate."
          description="The profile may belong to someone who is no longer on the team."
          actions={
            <Link href={backHref} className={buttonVariants({ variant: "secondary" })}>
              <ArrowLeft aria-hidden="true" />
              {backLabel}
            </Link>
          }
        />
        <GlassPanel className="">
          <EmptyState
            icon={Users}
            title="Profile not found"
            description="Head back to the team view and choose a member from the list."
          />
        </GlassPanel>
      </>
    );
  }

  const isDeveloper = isDeveloperRole(target.role);
  const responsibilities = activeSprint
    ? getResponsibilitiesForUser(state, target.id, activeSprint.id)
    : [];
  const tasks = activeSprint ? getTasksForUser(state, target.id, activeSprint.id) : [];
  const doneTasks = tasks.filter((task) => task.status === "done").length;
  const activeTasks = tasks
    .filter((task) => task.status !== "done")
    .sort(
      (a, b) =>
        TASK_STATUS_META[b.status].weight - TASK_STATUS_META[a.status].weight ||
        a.dueDate?.localeCompare(b.dueDate ?? "9999") ||
        0,
    );
  const openBlockerCount = activeSprint
    ? getOpenBlockers(state, activeSprint.id).filter(
        (blocker) =>
          tasks.some((task) => task.id === blocker.taskId) ||
          blocker.reportedBy === target.id,
      ).length
    : 0;
  const badges = getUserAchievements(state, target.id);
  const earnedBadges = badges.filter((badge) => badge.earnedAt);
  const xp = getXpTotal(state, target.id);
  const level = getLevelInfo(xp);
  const streak = getStreak(state, target.id);
  const roleTone = target.role === "supervisor" ? "mint" : target.role === "lead" ? "violet" : "info";

  const completedSprints = getTeamSprints(state)
    .filter((sprint) => sprint.status === "completed")
    .filter((sprint) => {
      const hasTasks = state.tasks.some(
        (task) => task.sprintId === sprint.id && task.assigneeId === target.id,
      );
      const hasPlan = state.plans.some(
        (plan) => plan.sprintId === sprint.id && plan.userId === target.id,
      );
      return hasTasks || hasPlan;
    });

  const permissions = PERMISSION_MATRIX.filter(
    (row) => row.roles[target.role] !== false,
  );
  const targetActivity = state.activity
    .filter(
      (event) =>
        event.actorId === target.id &&
        (!state.activeTeamId || !event.teamId || event.teamId === state.activeTeamId),
    )
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 7);
  const today = dateOnly(state.demoNow);

  return (
    <>
      <PageHeader
        eyebrow={`${ROLE_LABELS[target.role]} profile · ${activeTeam?.name ?? "No team selected"}`}
        title={target.name}
        description={`${target.title}. ${ROLE_DESCRIPTIONS[target.role]}`}
        actions={
          <>
            <Link href={backHref} className={buttonVariants({ variant: "secondary" })}>
              <ArrowLeft aria-hidden="true" />
              {backLabel}
            </Link>
            {viewer.role === "lead" ? (
              <Link href="/settings?tab=team" className={buttonVariants({ variant: "primary" })}>
                Manage team
                <ArrowUpRight aria-hidden="true" />
              </Link>
            ) : null}
          </>
        }
      />

      {/* Profile hero */}
      <GlassPanel as="section" className="relative overflow-hidden p-5 sm:p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-36 size-80 rounded-full bg-mint/[0.065] blur-3xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center">
            <Avatar name={target.name} tone={target.avatarTone} size="2xl" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={roleTone}>{ROLE_LABELS[target.role]}</Badge>
                {membership ? (
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
                    {membership.teamRole === "lead" ? "Team lead" : "Team member"}{" "}
                    · joined {fmtDate(membership.joinedAt, "d MMM yyyy")}
                  </span>
                ) : null}
              </div>
              <p className="mt-2 text-[15px] font-medium text-ink">{target.title}</p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="size-3.5 text-faint" aria-hidden="true" />
                  {target.email}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5 text-faint" aria-hidden="true" />
                  {target.timezone}
                </span>
                {activeSprint ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Flag className="size-3.5 text-faint" aria-hidden="true" />
                    {activeSprint.code} · {activeSprint.name.split("—")[0].trim()}
                  </span>
                ) : null}
              </div>
            </div>
          </div>

          {isDeveloper && activeSprint ? (
            <div className="grid shrink-0 grid-cols-3 gap-2 sm:gap-2.5 lg:w-[300px]">
              <HeroStat label="Tasks done" value={`${doneTasks}/${tasks.length}`} />
              <HeroStat label="Open blockers" value={`${openBlockerCount}`} />
              <HeroStat label="Sprint progress" value={`${getSprintProgress(state, activeSprint)}%`} />
            </div>
          ) : null}
        </div>
      </GlassPanel>

      {isDeveloper ? (
        <div className="mt-4 grid gap-4 xl:grid-cols-12">
          <div className="space-y-4 xl:col-span-8">
            {/* Responsibilities */}
            <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="profile-responsibilities-title">
              <SectionHeader
                id="profile-responsibilities-title"
                eyebrow="Domain of accountability"
                title={`Responsibilities${activeSprint ? ` · ${activeSprint.code}` : ""}`}
                description="What they own the outcome of. The weekly plan is how they choose to get there."
              />
              {responsibilities.length === 0 ? (
                <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-dashed border-line px-4 py-4">
                  <Target className="mt-0.5 size-4 shrink-0 text-faint" aria-hidden="true" />
                  <p className="text-xs leading-relaxed text-muted">
                    No responsibilities are assigned for the current sprint. They may still be
                    shaping a plan or between assignments.
                  </p>
                </div>
              ) : (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {responsibilities.map((responsibility) => {
                    const color: GoalTone = responsibility.color;
                    const linked = state.tasks.filter(
                      (task) => task.responsibilityId === responsibility.id,
                    );
                    const done = linked.filter((task) => task.status === "done").length;
                    return (
                      <article
                        key={responsibility.id}
                        className="rounded-2xl border border-line bg-tint/[0.03] p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase leading-none tracking-[0.07em]",
                              responsibility.origin === "self_initiated"
                                ? TONE_CHIP.violet
                                : TONE_CHIP[color],
                            )}
                          >
                            {responsibility.origin === "self_initiated" ? (
                              <Lightbulb className="size-2.5" aria-hidden="true" />
                            ) : (
                              <ShieldCheck className="size-2.5" aria-hidden="true" />
                            )}
                            {responsibility.origin === "self_initiated"
                              ? "Self-initiated"
                              : "Assigned responsibility"}
                          </span>
                          <span className="font-mono text-[10px] text-faint">
                            {done}/{linked.length} done
                          </span>
                        </div>
                        <h3 className="serif-accent mt-2.5 text-[22px] leading-[1.08] text-ink">
                          {responsibility.title}
                        </h3>
                        <p className="mt-2 text-xs leading-relaxed text-muted">
                          {responsibility.summary}
                        </p>
                        {responsibility.expectations ? (
                          <p className="mt-2.5 border-t border-line pt-2.5 text-[11.5px] leading-relaxed text-faint">
                            <span className="font-medium text-muted">What good looks like: </span>
                            {responsibility.expectations}
                          </p>
                        ) : null}
                        <Progress
                          value={linked.length > 0 ? Math.round((done / linked.length) * 100) : 0}
                          tone={responsibility.origin === "self_initiated" ? "violet" : color}
                          size="sm"
                          className="mt-3.5"
                          label={`${responsibility.title} progress`}
                        />
                      </article>
                    );
                  })}
                </div>
              )}
            </GlassPanel>

            {/* Current tasks */}
            <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="profile-tasks-title">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p id="profile-tasks-title" className="eyebrow">
                    Work in motion
                  </p>
                  <h2 className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
                    Active tasks{activeSprint ? ` on ${activeSprint.code}` : ""}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    What they are actually doing about their responsibilities. Tasks are visible;
                    implementation choices stay theirs.
                  </p>
                </div>
                <span className="font-mono text-[10px] text-faint">
                  {activeTasks.length} active · {doneTasks} delivered
                </span>
              </div>

              {activeTasks.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-line px-3.5 py-4 text-xs leading-relaxed text-faint">
                  No active tasks on the board right now.
                </p>
              ) : (
                <ul className="mt-4 space-y-2">
                  {activeTasks.map((task) => {
                    const blocked = getOpenBlockers(state, activeSprint?.id).some(
                      (blocker) => blocker.taskId === task.id,
                    );
                    return (
                      <li key={task.id}>
                        <Link
                          href={`/board?task=${task.id}`}
                          className="group flex items-start gap-3 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3 transition-[border-color,background-color] hover:border-line-strong hover:bg-tint/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                        >
                          <span
                            className={cn(
                              "mt-1.5 size-2 shrink-0 rounded-full",
                              TASK_STATUS_META[task.status].dot,
                            )}
                            aria-hidden="true"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="font-mono text-[10px] tracking-[0.05em] text-faint">
                                {task.key}
                              </span>
                              <TaskStatusPill status={task.status} />
                              {blocked ? (
                                <span className="font-mono text-[9px] uppercase tracking-[0.07em] text-coral">
                                  Blocked
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-1.5 block text-[13px] font-medium leading-snug text-ink">
                              {task.title}
                            </span>
                            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                              <PriorityBadge priority={task.priority} />
                              {task.dueDate ? (
                                <span
                                  className={cn(
                                    "font-mono text-[10px]",
                                    task.dueDate < today ? "text-coral" : "text-faint",
                                  )}
                                >
                                  Due {fmtDate(task.dueDate, "EEE d MMM")}
                                </span>
                              ) : null}
                              {task.subtasks.length > 0 ? (
                                <span className="font-mono text-[10px] text-faint">
                                  {task.subtasks.filter((item) => item.done).length}/
                                  {task.subtasks.length} subtasks
                                </span>
                              ) : null}
                            </span>
                          </span>
                          <ArrowUpRight
                            className="mt-0.5 size-3.5 shrink-0 text-faint transition-colors group-hover:text-mint"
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

          {/* Side rail */}
          <div className="space-y-4 xl:col-span-4">
            <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="profile-recognition-title">
              <div className="flex items-center justify-between gap-3">
                <p id="profile-recognition-title" className="eyebrow flex items-center gap-2">
                  <Award className="size-3.5 text-mint" aria-hidden="true" />
                  Recognition
                </p>
                <Link
                  href="/achievements"
                  className="inline-flex items-center gap-1 rounded-md px-1 text-[11px] font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  Achievements
                  <ArrowUpRight className="size-3" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-4 flex items-center gap-4">
                <RingProgress
                  value={level.progress}
                  size={82}
                  stroke={5}
                  tone="mint"
                  label={`Level ${level.level}: ${level.xpToNext} XP to the next level`}
                >
                  <span className="font-serif text-[28px] leading-none text-ink">
                    {level.level}
                  </span>
                  <span className="mt-0.5 font-mono text-[8px] uppercase tracking-[0.12em] text-faint">
                    Level
                  </span>
                </RingProgress>
                <div className="min-w-0">
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-mint">
                    {level.title}
                  </p>
                  <p className="mt-1 text-[24px] font-medium leading-none tracking-[-0.03em] text-ink">
                    {xp.toLocaleString()}{" "}
                    <span className="text-xs font-normal tracking-normal text-faint">XP</span>
                  </p>
                  <p className="mt-1.5 text-[11.5px] leading-relaxed text-muted">
                    {level.isMax
                      ? "Top level reached."
                      : `${level.xpToNext} XP to Level ${level.level + 1}`}
                  </p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5">
                  <p className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
                    Plan streak
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-ink">
                    {streak.planningCount} week{streak.planningCount === 1 ? "" : "s"}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5">
                  <p className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
                    Reflection streak
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-ink">
                    {streak.reviewCount} week{streak.reviewCount === 1 ? "" : "s"}
                  </p>
                </div>
              </div>

              <div className="mt-4 border-t border-line pt-4">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-faint">
                  Badges · {earnedBadges.length} of {badges.length}
                </p>
                {earnedBadges.length === 0 ? (
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    No badges earned yet. The first delivered task opens the first one.
                  </p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-2.5">
                    {earnedBadges.map(({ achievement, earnedAt }) => {
                      const Icon = BADGE_ICONS[achievement.icon] ?? Award;
                      return (
                        <li key={achievement.id} title={`${achievement.title} · earned ${fmtDate(earnedAt as string, "d MMM yyyy")}`}>
                          <span
                            className={cn(
                              "inline-flex size-10 items-center justify-center rounded-full border-2",
                              TONE_CHIP[achievement.tone],
                            )}
                            aria-label={`${achievement.title}, earned ${fmtDate(earnedAt as string, "d MMM yyyy")}`}
                          >
                            <Icon className="size-4" aria-hidden="true" />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </GlassPanel>

            {completedSprints.length > 0 ? (
              <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="profile-history-title">
                <p id="profile-history-title" className="eyebrow">
                  Sprint history
                </p>
                <ul className="mt-3.5 space-y-3">
                  {completedSprints.map((sprint) => {
                    const retro = state.retrospectives.find(
                      (item) => item.sprintId === sprint.id && item.status === "published",
                    );
                    return (
                      <li key={sprint.id} className="border-b border-line pb-3 last:border-0 last:pb-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-[12.5px] font-medium leading-snug text-ink">
                            {sprint.name}
                          </p>
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
                        </div>
                        <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">
                          {formatDateRange(sprint.startDate, sprint.endDate)} ·{" "}
                          {sprint.objectives.length} objective{sprint.objectives.length === 1 ? "" : "s"}
                        </p>
                        {retro ? (
                          <p className="mt-2 line-clamp-2 text-[11.5px] leading-relaxed text-muted">
                            {retro.summary}
                          </p>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </GlassPanel>
            ) : null}

            <p className="px-2 text-[11px] leading-relaxed text-faint">
              A profile is context, not a verdict. Use it to understand what someone owns and
              where they might need help — never to compare people.
            </p>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 xl:grid-cols-12">
          <GlassPanel as="section" className="p-5 sm:p-6 xl:col-span-7" aria-labelledby="profile-access-title">
            <p id="profile-access-title" className="eyebrow text-mint">
              Role &amp; access
            </p>
            <h2 className="serif-accent mt-2 text-[28px] leading-[1.08] text-ink">
              {ROLE_LABELS[target.role]} in {activeTeam?.name ?? "No team selected"}
            </h2>
            <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-muted">
              {ROLE_DESCRIPTIONS[target.role]}
            </p>
            <ul className="mt-5 space-y-3">
              {permissions.map((permission) => (
                <li key={permission.label} className="flex items-start gap-3 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-mint" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-medium text-ink">{permission.label}</p>
                    <p className="mt-0.5 text-[11.5px] leading-relaxed text-muted">
                      {permission.description}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[11px] leading-relaxed text-faint">
              {permissions.length} capability group{permissions.length === 1 ? "" : "s"} at this
              scope.{" "}
              {target.role === "lead"
                ? "Lead developers run workspace setup, sprints, the board, and their own plans and tasks, and can review teammates' plans and requests. Nobody can approve their own work."
                : target.role === "supervisor"
                  ? "Supervisors provide non-technical oversight: they review plans, decide approval requests, and follow team signals."
                  : "Developers own their weekly plans, tasks, blockers, and approval requests; they do not manage the workspace."}
            </p>
          </GlassPanel>

          <div className="space-y-4 xl:col-span-5">
            <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="profile-activity-title">
              <div className="flex items-center justify-between gap-3">
                <p id="profile-activity-title" className="eyebrow">
                  Recent activity
                </p>
                <span className="font-mono text-[10px] text-faint">
                  {targetActivity.length} event{targetActivity.length === 1 ? "" : "s"}
                </span>
              </div>
              {targetActivity.length === 0 ? (
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  No recorded activity yet. New actions they take in the workspace will show up
                  here.
                </p>
              ) : (
                <ol className="mt-3.5 space-y-3.5">
                  {targetActivity.map((event) => (
                    <li key={event.id} className="flex items-start gap-2.5">
                      <span className="mt-1 inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-line bg-tint/[0.035] text-faint">
                        <NotebookPen className="size-3" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs leading-relaxed text-muted">
                          <span className="font-medium text-ink">{target.name.split(" ")[0]}</span>{" "}
                          {event.text}
                        </p>
                        <p className="mt-0.5 font-mono text-[9.5px] text-faint">
                          {relativeTime(event.at, state.demoNow)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </GlassPanel>

            <GlassPanel as="section" className="p-5 sm:p-6">
              <p className="eyebrow">Team &amp; workspace</p>
              <dl className="mt-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-faint">
                    <Users className="size-3.5" aria-hidden="true" />
                    Team
                  </dt>
                  <dd className="text-right font-medium text-ink">{activeTeam?.name ?? "No team selected"}</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-faint">
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    Joined
                  </dt>
                  <dd className="text-right font-medium text-ink">
                    {membership ? fmtDate(membership.joinedAt, "d MMM yyyy") : "Not a team member"}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-faint">
                    <ListChecks className="size-3.5" aria-hidden="true" />
                    Team size
                  </dt>
                  <dd className="text-right font-medium text-ink">{teamUsers.length} people</dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="inline-flex items-center gap-2 text-faint">
                    <Flag className="size-3.5" aria-hidden="true" />
                    Current sprint
                  </dt>
                  <dd className="text-right font-medium text-ink">
                    {activeSprint ? activeSprint.code : "None"}
                  </dd>
                </div>
              </dl>
              <p className="mt-4 border-t border-line pt-3.5 text-[11px] leading-relaxed text-faint">
                Supervisors do not earn XP or badges. Recognition belongs to the lead developer
                and developers doing the delivery work.
              </p>
            </GlassPanel>
          </div>
        </div>
      )}
    </>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-tint/[0.035] px-3 py-3">
      <p className="font-mono text-[8.5px] uppercase leading-tight tracking-[0.1em] text-faint">
        {label}
      </p>
      <p className="mt-2 font-serif text-[28px] leading-none text-ink">{value}</p>
    </div>
  );
}
