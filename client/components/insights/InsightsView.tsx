"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import {
  CheckCircle2,
  CircleDot,
  RotateCcw,
  Target,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { FillForMe } from "@/components/common/FillForMe";
import { ParticipationList } from "@/components/common/ParticipationList";
import { ReviewOutcomePill } from "@/components/common/Meta";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  getActiveSprint,
  getCurrentUser,
  getCurrentWeek,
  getObjectiveRows,
  getOpenBlockers,
  getPlanParticipation,
  getPreviousWeek,
  getResolvedBlockers,
  getRetrospectives,
  getReviewParticipation,
  getSprint,
  getSprintDaysLeft,
  getSprintProgress,
  getTask,
  getUnfinishedCommitments,
  getUser,
} from "@/lib/domain";
import { suggestRetro } from "@/lib/drafts";
import {
  dateOnly,
  dayDiff,
  firstName,
  fmtDate,
  formatDateRange,
  relativeTime,
} from "@/lib/format";
import { can } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { GoalTone, Retrospective, Sprint } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";
import { GlassButton } from "@/components/neoteric/glass-button";

const STATUS_LABEL: Record<string, { label: string; tone: GoalTone }> = {
  done: { label: "Delivered", tone: "mint" },
  on_track: { label: "On track", tone: "sky" },
  at_risk: { label: "At risk", tone: "coral" },
  planned: { label: "Not started", tone: "amber" },
};

const RETRO_STATUS_LABEL: Record<
  Retrospective["status"],
  { label: string; className: string }
> = {
  draft: { label: "Draft", className: "border-line bg-tint/[0.045] text-muted" },
  collecting: {
    label: "Collecting themes",
    className: "border-amber/25 bg-amber/10 text-amber",
  },
  published: {
    label: "Published",
    className: "border-mint/25 bg-mint/10 text-mint",
  },
};

const EXPERIMENT_LABEL: Record<string, { label: string; tone: "violet" | "mint" | "amber" }> = {
  trying: { label: "Trying", tone: "violet" },
  adopted: { label: "Adopted", tone: "mint" },
  paused: { label: "Paused", tone: "amber" },
};

export function InsightsView() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  const [retroOpen, setRetroOpen] = useState(false);

  if (!sprint) {
    return (
      <>
        <PageHeader
          eyebrow="Team insights"
          title="Team insights"
          description="Signals to help you remove obstacles and improve the system — never to rank people."
        />
        <GlassPanel className="">
          <EmptyState
            icon={Target}
            title="No active sprint to look at"
            description="Once a sprint is under way, objectives, participation, blockers, and retrospectives will appear here."
          />
        </GlassPanel>
      </>
    );
  }

  const currentWeek = getCurrentWeek(sprint, state.demoNow);
  const previousWeek = currentWeek ? getPreviousWeek(sprint, currentWeek.weekStart) : undefined;
  const objectiveRows = getObjectiveRows(state, sprint);
  const sprintProgress = getSprintProgress(state, sprint);
  const shippedObjectives = objectiveRows.filter((row) => row.status === "done").length;
  const planPart = currentWeek
    ? getPlanParticipation(state, sprint.id, currentWeek.weekStart)
    : undefined;
  const reviewPart = previousWeek
    ? getReviewParticipation(state, sprint.id, previousWeek.weekStart)
    : undefined;
  const openBlockers = getOpenBlockers(state, sprint.id);
  const resolvedBlockers = getResolvedBlockers(state, sprint.id);
  const unfinished = getUnfinishedCommitments(state, sprint.id);
  const sprintTasks = state.tasks.filter((task) => task.sprintId === sprint.id);
  const responsibilities = state.responsibilities.filter(
    (responsibility) => responsibility.sprintId === sprint.id,
  );
  const workByResponsibility = [...responsibilities]
    .map((responsibility) => {
      const tasks = sprintTasks.filter(
        (task) => task.responsibilityId === responsibility.id,
      );
      const done = tasks.filter((task) => task.status === "done").length;
      return {
        responsibility,
        total: tasks.length,
        done,
        share: sprintTasks.length > 0 ? Math.round((tasks.length / sprintTasks.length) * 100) : 0,
      };
    })
    .sort((a, b) => b.total - a.total);
  const retrospectives = getRetrospectives(state);
  const activeRetro = retrospectives.find((retro) => retro.sprintId === sprint.id);
  const canStartRetro = can(user.role, "start_retrospective");
  const daysLeft = getSprintDaysLeft(sprint, state.demoNow);
  const today = dateOnly(state.demoNow);

  return (
    <>
      <PageHeader
        eyebrow={`${sprint.code} · ${currentWeek?.label ?? "Sprint"}${daysLeft === 0 ? " · Closes today" : ` · ${daysLeft} days left`}`}
        title="Insights"
        description="Signals for unblocking and support. Not a scorecard."
        actions={
          user.role === "lead" ? (
            <Link
              href="/settings?tab=notifications"
              className={buttonVariants({ variant: "secondary" })}
            >
              Settings
            </Link>
          ) : undefined
        }
      />

      <GlassPanel as="section"
        className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x"
        aria-label="Team summary"
      >
        <div className="p-4 sm:p-5">
          <p className="text-[11px] text-faint">Sprint progress</p>
          <p className="mt-1.5 text-[26px] font-medium leading-none tracking-[-0.025em] text-mint">
            {sprintProgress}%
          </p>
          <p className="mt-2 text-[11.5px] leading-snug text-muted">
            {shippedObjectives} of {objectiveRows.length} objectives delivered
          </p>
        </div>
        <div className="border-l border-line p-4 sm:border-l-0 sm:p-5">
          <p className="text-[11px] text-faint">Plans in</p>
          <p className="mt-1.5 text-[26px] font-medium leading-none tracking-[-0.025em] text-ink">
            {planPart ? `${planPart.submitted}/${planPart.total}` : "—"}
          </p>
          <p className="mt-2 text-[11.5px] leading-snug text-muted">
            {currentWeek
              ? `${currentWeek.label} · ${planPart?.draft ?? 0} draft · ${planPart?.notStarted ?? 0} not started`
              : "No current week"}
          </p>
        </div>
        <div className="border-t border-line p-4 sm:border-l sm:border-t-0 sm:p-5">
          <p className="text-[11px] text-faint">Reflections in</p>
          <p className="mt-1.5 text-[26px] font-medium leading-none tracking-[-0.025em] text-ink">
            {reviewPart ? `${reviewPart.submitted}/${reviewPart.total}` : "—"}
          </p>
          <p className="mt-2 text-[11.5px] leading-snug text-muted">
            {previousWeek
              ? `${previousWeek.label} · ${reviewPart?.draft ?? 0} draft · ${reviewPart?.notStarted ?? 0} not started`
              : "No completed week yet"}
          </p>
        </div>
        <div className="border-l border-t border-line p-4 sm:border-l-0 sm:border-t-0 sm:p-5">
          <p className="text-[11px] text-faint">Open blockers</p>
          <p
            className={cn(
              "mt-1.5 text-[26px] font-medium leading-none tracking-[-0.025em]",
              openBlockers.length > 0 ? "text-amber" : "text-mint",
            )}
          >
            {openBlockers.length}
          </p>
          <p className="mt-2 text-[11.5px] leading-snug text-muted">
            {resolvedBlockers.length} resolved this sprint
          </p>
        </div>
      </GlassPanel>

      <div className="mt-4 grid gap-4 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="objectives-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="objectives-title" className="text-sm font-medium text-ink">
                Objectives
              </h2>
              <span className="text-xs text-faint">
                {formatDateRange(sprint.startDate, sprint.endDate)}
              </span>
            </div>
            <ol className="mt-3">
              {objectiveRows.map((row) => {
                const meta = STATUS_LABEL[row.status];
                const tone =
                  row.status === "done"
                    ? "mint"
                    : row.status === "at_risk"
                      ? "coral"
                      : row.status === "on_track"
                        ? "sky"
                        : "amber";
                return (
                  <li
                    key={row.objective.id}
                    className="border-t border-line py-3 first:border-t-0 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-[13px] leading-snug text-ink">{row.objective.title}</p>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="text-[11px] text-faint">{meta.label}</span>
                        <span className="w-8 text-right font-mono text-[10px] tabular-nums text-muted">
                          {row.progress}%
                        </span>
                      </div>
                    </div>
                    <Progress
                      value={row.progress}
                      tone={tone}
                      size="sm"
                      className="mt-2"
                      label={`${row.objective.title} progress`}
                    />
                  </li>
                );
              })}
            </ol>
          </GlassPanel>

          {currentWeek ? (
            <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="participation-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="participation-title" className="text-sm font-medium text-ink">
                  Planning this week
                </h2>
                <Link
                  href="/approvals?tab=plans"
                  className="rounded-md text-xs font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  Review plans
                </Link>
              </div>
              <ParticipationList
                className="mt-3"
                sprintId={sprint.id}
                weekStart={currentWeek.weekStart}
                reviewWeekStart={previousWeek?.weekStart}
              />
            </GlassPanel>
          ) : null}

          {unfinished.length > 0 ? (
            <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="unfinished-title">
              <div className="flex items-center justify-between gap-3">
                <h2 id="unfinished-title" className="text-sm font-medium text-ink">
                  Unfinished commitments
                </h2>
                <span className="text-xs text-faint">{unfinished.length} reported</span>
              </div>
              <ul className="mt-1">
                {unfinished.map((item) => (
                  <li
                    key={item.commitment.id}
                    className="border-t border-line py-3.5 first:border-t-0"
                  >
                    <div className="flex items-start gap-3">
                      {item.user ? (
                        <Avatar
                          name={item.user.name}
                          tone={item.user.avatarTone}
                          size="sm"
                          className="mt-0.5"
                        />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-[13px] font-medium leading-snug text-ink">
                            {item.commitment.title}
                          </p>
                          <ReviewOutcomePill outcome={item.outcome} short />
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {item.note || "No note added."}
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </GlassPanel>
          ) : null}
        </div>

        <div className="space-y-4 xl:col-span-4">
          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="blockers-insight-title">
            <div className="flex items-center justify-between gap-3">
              <h2 id="blockers-insight-title" className="text-sm font-medium text-ink">
                Open blockers
              </h2>
              <span className="text-xs text-faint">{openBlockers.length}</span>
            </div>
            {openBlockers.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-muted">
                Runway is clear. Nothing is blocked in {sprint.code}.
              </p>
            ) : (
              <ul className="mt-1">
                {openBlockers.map((blocker) => {
                  const task = getTask(state, blocker.taskId);
                  const reporter = getUser(state, blocker.reportedBy);
                  const age = Math.max(0, dayDiff(today, dateOnly(blocker.reportedAt)));
                  return (
                    <li key={blocker.id} className="border-t border-line first:border-t-0">
                      <Link
                        href={`/board?task=${blocker.taskId}`}
                        className="group block py-3.5 focus-visible:outline-none"
                      >
                        <p className="text-[13px] font-medium leading-snug text-ink">
                          {task ? `${task.key} · ${task.title}` : blocker.description}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          {blocker.requiredAssistance}
                        </p>
                        <p className="mt-1.5 text-[11px] text-faint">
                          {reporter ? firstName(reporter.name) : "Teammate"} ·{" "}
                          {age === 0 ? "today" : `${age}d open`}
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassPanel>

          <GlassPanel as="details" className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 sm:px-5 [&::-webkit-details-marker]:hidden">
              <div>
                <h2 className="text-sm font-medium text-ink">Work distribution</h2>
                <p className="mt-1 text-xs text-muted">By responsibility, not by person.</p>
              </div>
              <span
                className="text-faint transition-transform group-open:rotate-90"
                aria-hidden="true"
              >
                ›
              </span>
            </summary>
            <div className="border-t border-line px-4 py-4 sm:px-5">
              {workByResponsibility.length === 0 ? (
                <p className="text-xs text-muted">No responsibilities assigned yet.</p>
              ) : (
                <ul className="space-y-3">
                  {workByResponsibility.map(({ responsibility, total, done, share }) => (
                    <li key={responsibility.id}>
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="truncate text-ink">{responsibility.title}</span>
                        <span className="shrink-0 text-faint">
                          {done}/{total} done · {share}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-tint/[0.07]">
                        <div
                          className="h-full rounded-full bg-tint/[0.24]"
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </GlassPanel>
        </div>
      </div>

      <section className="mt-6" aria-labelledby="retrospectives-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="retrospectives-title" className="text-sm font-medium text-ink">
              Retrospectives
            </h2>
            <p className="mt-1 text-xs text-muted">
              What the team learned, and what it will try next.
            </p>
          </div>
          {canStartRetro && !activeRetro ? (
            <GlassButton
              radius={18}
              style={{ height: 36, padding: "0 16px", fontSize: 12 }}
              onClick={() => setRetroOpen(true)}
            >
              Start retrospective
            </GlassButton>
          ) : null}
        </div>

        <div className="mt-3 space-y-4">
          {canStartRetro && !activeRetro ? (
            <p className="rounded-[14px] border border-dashed border-line px-4 py-3.5 text-xs leading-relaxed text-muted">
              {daysLeft > 0
                ? `${sprint.code} retrospective hasn't started. ${daysLeft} day${daysLeft === 1 ? "" : "s"} remain — capture themes while they're fresh.`
                : `${sprint.code} has closed. Start the retrospective to capture what the team learned.`}
            </p>
          ) : null}

          {retrospectives.length === 0 ? (
            <GlassPanel as="p" className="px-4 py-6 text-xs text-muted">
              No retrospectives recorded yet.
            </GlassPanel>
          ) : (
            retrospectives.map((retro) => {
              const retroSprint = getSprint(state, retro.sprintId);
              if (!retroSprint) return null;
              return <RetroCard key={retro.id} retro={retro} sprint={retroSprint} />;
            })
          )}
        </div>
      </section>

      <RetroDialog open={retroOpen} onOpenChange={setRetroOpen} sprint={sprint} />
    </>
  );
}

function RetroCard({
  retro,
  sprint,
}: {
  retro: Retrospective;
  sprint: Sprint;
}) {
  const state = useAppStore();
  const status = RETRO_STATUS_LABEL[retro.status];
  const isActive = sprint.status === "active";
  return (
    <GlassPanel as="article" className="overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-mint">
              {sprint.code}
            </span>
            <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase leading-none tracking-[0.08em]", status.className)}>
              {status.label}
            </span>
            {isActive ? (
              <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
                Current sprint
              </span>
            ) : null}
          </div>
          <h3 className="serif-accent mt-2 text-[25px] leading-[1.1] text-ink">
            {sprint.name}
          </h3>
          <p className="mt-1 font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">
            {formatDateRange(sprint.startDate, sprint.endDate)}
            {retro.publishedAt
              ? ` · published ${fmtDate(retro.publishedAt, "d MMM yyyy")}`
              : retro.createdAt
                ? ` · opened ${relativeTime(retro.createdAt, state.demoNow)}`
                : ""}
            {retro.participation > 0 ? ` · ${retro.participation} voices` : ""}
          </p>
        </div>
        {retro.status === "collecting" ? (
          <p className="max-w-[230px] text-[11px] leading-relaxed text-faint">
            A working record from the retrospective conversation. Share it with the team and
            refine the themes together.
          </p>
        ) : null}
      </div>

      <div className="px-5 py-5 sm:px-6">
        <p className="max-w-4xl text-[13.5px] leading-relaxed text-muted">{retro.summary}</p>

        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          <div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-mint">
              What worked
            </p>
            <ul className="mt-3 space-y-2.5">
              {retro.whatWorked.map((item, index) => (
                <li key={`${item}_${index}`} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-muted">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-amber">
              What didn&apos;t
            </p>
            <ul className="mt-3 space-y-2.5">
              {retro.whatDidnt.map((item, index) => (
                <li key={`${item}_${index}`} className="flex items-start gap-2.5 text-[12.5px] leading-relaxed text-muted">
                  <CircleDot className="mt-0.5 size-3.5 shrink-0 text-amber" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-violet">
              What we&apos;ll try
            </p>
            <ul className="mt-3 space-y-2.5">
              {retro.experiments.map((experiment) => {
                const owner = getUser(state, experiment.ownerId);
                const meta = EXPERIMENT_LABEL[experiment.status] ?? EXPERIMENT_LABEL.trying;
                return (
                  <li
                    key={experiment.id}
                    className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5"
                  >
                    <p className="text-[12.5px] font-medium leading-snug text-ink">
                      {experiment.title}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge tone={meta.tone}>{meta.label}</Badge>
                      {owner ? (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.05em] text-faint">
                          <Avatar name={owner.name} tone={owner.avatarTone} size="xs" />
                          {firstName(owner.name)}
                        </span>
                      ) : null}
                    </div>
                  </li>
                );
              })}
              {retro.experiments.length === 0 ? (
                <li className="text-xs leading-relaxed text-faint">
                  No experiments were recorded for this sprint.
                </li>
              ) : null}
            </ul>
          </div>
        </div>
      </div>
    </GlassPanel>
  );
}

function RetroDialog({
  open,
  onOpenChange,
  sprint,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sprint: Sprint;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0">
        <RetroForm
          key={`${sprint.id}:${open ? "open" : "closed"}`}
          sprint={sprint}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function RetroForm({
  sprint,
  onClose,
}: {
  sprint: Sprint;
  onClose: () => void;
}) {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const [summary, setSummary] = useState("");
  const [worked, setWorked] = useState("");
  const [didnt, setDidnt] = useState("");
  const [experiments, setExperiments] = useState("");
  const [error, setError] = useState("");
  const weeks = state.sprints.find((item) => item.id === sprint.id)?.objectives.length ?? 0;
  const toLines = (value: string) =>
    value
      .split("\n")
      .map((line) => line.replace(/^[-•]\s*/, "").trim())
      .filter(Boolean);

  const fillDraft = () => {
    const draft = suggestRetro(sprint);
    const needsSummary = !summary.trim();
    const needsWorked = !worked.trim();
    const needsDidnt = !didnt.trim();
    const needsExperiments = !experiments.trim();
    if (!needsSummary && !needsWorked && !needsDidnt && !needsExperiments) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsSummary) setSummary(draft.summary);
    if (needsWorked) setWorked(draft.worked);
    if (needsDidnt) setDidnt(draft.didnt);
    if (needsExperiments) setExperiments(draft.experiments);
    if (error) setError("");
    toast.success("Retrospective draft filled. Edit anything you like.");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const whatWorked = toLines(worked);
    const whatDidnt = toLines(didnt);
    if (!summary.trim()) {
      setError("Add a short summary of how the sprint felt from your side.");
      return;
    }
    if (whatWorked.length === 0 || whatDidnt.length === 0) {
      setError("Add at least one thing under “What worked” and one under “What didn't”.");
      return;
    }
    const result = await state.startRetrospective({
      sprintId: sprint.id,
      summary,
      whatWorked,
      whatDidnt,
      experiments: toLines(experiments).map((title) => ({ title, ownerId: user.id })),
    });
    if (!result.ok) {
      setError(result.message ?? "Could not open the retrospective.");
      return;
    }
    toast.success(result.message ?? "Retrospective opened.");
    onClose();
  };

  return (
    <>
      <div className="border-b border-line px-5 pb-5 pt-5 pr-14 sm:px-6 sm:pt-6">
        <DialogHeader
          eyebrow={`Retrospective · ${sprint.code} · ${weeks} objective${weeks === 1 ? "" : "s"}`}
          title="Gather the learning."
          description="Start with your own read of the sprint. Keep it honest and specific — the point is the next sprint, not a verdict on this one."
        />
      </div>

      <form onSubmit={submit} className="max-h-[68vh] space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
        <FillForMe onFill={fillDraft} />
        <div>
          <label htmlFor="retro-summary" className="text-xs font-medium text-ink">
            How did this sprint feel from your side?
          </label>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">
            Two or three sentences. What stands out when you look back at the whole sprint?
          </p>
          <Textarea
            id="retro-summary"
            value={summary}
            onChange={(event) => {
              setSummary(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. A steady sprint. The team shipped the foundation early, then lost time to a dependency outside our control."
            className="mt-2.5 min-h-20"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="retro-worked" className="text-xs font-medium text-mint">
              What worked?
            </label>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">
              One per line. Things worth repeating.
            </p>
            <Textarea
              id="retro-worked"
              value={worked}
              onChange={(event) => {
                setWorked(event.target.value);
                if (error) setError("");
              }}
              placeholder={"Pairing on tricky setup\nWriting outcomes before tasks"}
              className="mt-2.5 min-h-28 text-xs"
            />
          </div>
          <div>
            <label htmlFor="retro-didnt" className="text-xs font-medium text-amber">
              What didn&apos;t work?
            </label>
            <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">
              One per line. Systems and decisions, not people.
            </p>
            <Textarea
              id="retro-didnt"
              value={didnt}
              onChange={(event) => {
                setDidnt(event.target.value);
                if (error) setError("");
              }}
              placeholder={"A dependency decision landed too late\nHandoff notes were treated as a finish-line task"}
              className="mt-2.5 min-h-28 text-xs"
            />
          </div>
        </div>

        <div>
          <label htmlFor="retro-experiments" className="text-xs font-medium text-violet">
            What will we try next?
          </label>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">
            One experiment per line. They start as “Trying”, owned by you for now — the team can
            reassign or adopt them later. Leave this empty if nothing is clear yet.
          </p>
          <Textarea
            id="retro-experiments"
            value={experiments}
            onChange={(event) => setExperiments(event.target.value)}
            placeholder={"Draft handoff notes as tasks are finished\nTimebox architecture decisions to one working day"}
            className="mt-2.5 min-h-24 text-xs"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-relaxed text-faint">
            Saved to Team Insights as your working record. Share the themes with the team in your
            retrospective conversation and refine them together.
          </p>
          <div className="flex shrink-0 justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              <RotateCcw aria-hidden="true" />
              Open retrospective
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
