"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Flag,
  NotebookPen,
  Pencil,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import {
  PlanStatusPill,
  PriorityBadge,
  ResponsibilityChip,
  ReviewOutcomePill,
} from "@/components/common/Meta";
import { CommitmentDialog } from "@/components/planning/CommitmentDialog";
import { WeeklyReviewDialog } from "@/components/planning/WeeklyReviewDialog";
import { NewApprovalDialog } from "@/components/approvals/NewApprovalDialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Textarea, inputClass } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Segmented } from "@/components/ui/segmented";
import {
  getActiveSprint,
  getCurrentUser,
  getCurrentWeek,
  getObjectiveRows,
  getPrimarySupervisor,
  getReviewablePlan,
  getReviewablePlans,
  getSprintWeeks,
  getWeekPlanBundle,
  getUser,
} from "@/lib/domain";
import type { SprintWeek } from "@/lib/domain";
import {
  dateOnly,
  eachDay,
  fmtDate,
  formatDateRange,
  relativeTime,
} from "@/lib/format";
import { isDeveloperRole } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type {
  Commitment,
  PlanStatus,
  Sprint,
  SprintMilestone,
  WeeklyPlan,
} from "@/lib/types";
import { cn, newId } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

type PlanningViewMode = "weekly" | "sprint";

export function PlanningView() {
  const state = useAppStore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const user = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  const weeks = useMemo(() => getSprintWeeks(sprint), [sprint]);
  const currentWeek = getCurrentWeek(sprint, state.demoNow);
  const weekParam = searchParams.get("week");

  // The mock calendar only uses two weeks, but keep the fallback for an empty sprint.
  const fallbackWeek: SprintWeek = {
    key: "none",
    label: "Week",
    index: 0,
    weekStart: dateOnly(state.demoNow),
    weekEnd: dateOnly(state.demoNow),
  };
  const selectedWeek =
    weeks.find((week) => week.weekStart === weekParam) ??
    currentWeek ??
    weeks[0] ??
    fallbackWeek;

  const [view, setView] = useState<PlanningViewMode>("weekly");
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [dialog, setDialog] = useState<{
    open: boolean;
    commitmentId: string | null;
    defaultDate: string;
  }>({ open: false, commitmentId: null, defaultDate: selectedWeek.weekStart });

  const updateParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(updates)) {
      if (value === null) params.delete(key);
      else params.set(key, value);
    }
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const bundle =
    sprint && isDeveloperRole(user.role)
      ? getWeekPlanBundle(state, user.id, selectedWeek, sprint.id)
      : undefined;
  const reviewable = sprint
    ? getReviewablePlan(state, user.id, sprint.id)
    : undefined;
  const pendingReflection =
    reviewable && reviewable.review?.status !== "submitted" ? reviewable : undefined;
  const reviewableCount = sprint
    ? getReviewablePlans(state, user.id, sprint.id, { includeSubmitted: true }).length
    : 0;
  const reviewOpen = searchParams.get("review") === "1";
  const editable = Boolean(
    bundle && ["draft", "not_started", "changes_requested"].includes(bundle.status),
  );
  const editableStatuses: string[] = ["draft", "not_started", "changes_requested"];
  const canSubmit = Boolean(
    bundle &&
      bundle.plan &&
      editableStatuses.includes(bundle.status) &&
      bundle.commitments.length > 0 &&
      bundle.commitments.every(
        (commitment) => commitment.title.trim() && commitment.expectedOutcome.trim(),
      ),
  );
  const today = dateOnly(state.demoNow);
  const dialogCommitment = dialog.commitmentId
    ? state.commitments.find((commitment) => commitment.id === dialog.commitmentId)
    : undefined;

  if (!sprint) {
    return (
      <>
        <PageHeader
          eyebrow="My planning"
          title="Plan the week. Own the outcome."
          description="You choose how the work gets done. Weekly planning turns your responsibilities into a handful of clear outcomes."
        />
        <GlassPanel className="">
          <EmptyState
            icon={Flag}
            title="No active sprint to plan for"
            description="When your lead developer defines the next sprint and your responsibility in it, your planning space will open here."
            action={
              <Link href="/board" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Open the board
              </Link>
            }
          />
        </GlassPanel>
      </>
    );
  }

  if (!isDeveloperRole(user.role)) {
    return (
      <>
        <PageHeader
          eyebrow="My planning"
          title="Planning belongs to the developer."
          description="Lead developers and developers shape and submit weekly plans. Supervisors review them in Approvals."
          actions={
            <Link href="/approvals?tab=plans" className={buttonVariants({ variant: "primary" })}>
              Open plan reviews
              <ArrowRight aria-hidden="true" />
            </Link>
          }
        />
      </>
    );
  }

  const changeWeek = (weekStart: string) => {
    setDialog((current) => ({ ...current, open: false }));
    updateParams({
      week: weekStart === currentWeek?.weekStart ? null : weekStart,
      review: null,
    });
  };

  const openCreate = (defaultDate: string) => {
    setDialog({ open: true, commitmentId: null, defaultDate });
  };

  const openEdit = (commitment: Commitment) => {
    setDialog({ open: true, commitmentId: commitment.id, defaultDate: commitment.scheduledDate });
  };

  const handleSubmit = async () => {
    if (!bundle?.plan) {
      toast.error("Add at least one commitment before submitting.");
      return;
    }
    const result = await state.submitWeeklyPlan(bundle.plan.id);
    if (!result.ok) {
      toast.error(result.message ?? "Could not submit the plan.");
      return;
    }
    toast.success(result.message ?? "Plan submitted for review.");
  };

  const handleDelete = async (commitment: Commitment) => {
    const result = await state.deleteCommitment(commitment.id);
    if (!result.ok) {
      toast.error(result.message ?? "Could not remove the commitment.");
      return;
    }
    toast.success("Commitment removed.");
  };

  const supervisor = getPrimarySupervisor(state);
  const pendingReviewLabel = reviewable?.week?.label ?? "last week";
  const reviewButtonLabel =
    reviewable?.review?.status === "submitted"
      ? `View ${pendingReviewLabel} reflection`
      : "Weekly reflection";

  return (
    <>
      <PageHeader
        eyebrow={`${selectedWeek.label} · ${formatDateRange(selectedWeek.weekStart, selectedWeek.weekEnd)}`}
        title="Planning"
        description="A few clear outcomes for the week. Submit for alignment, then adjust as reality changes."
        actions={
          reviewable ? (
            <Button variant="secondary" onClick={() => updateParams({ review: "1" })}>
              <NotebookPen aria-hidden="true" />
              {reviewButtonLabel}
              {reviewable.review?.status !== "submitted" ? (
                <span className="ml-0.5 size-1.5 rounded-full bg-violet" aria-hidden="true" />
              ) : null}
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Segmented
          ariaLabel="Planning view"
          value={view}
          onChange={(next) => setView(next)}
          options={[
            { value: "weekly", label: "Weekly plan" },
            { value: "sprint", label: "Sprint plan" },
          ]}
        />
        {view === "weekly" ? (
          <Segmented
            ariaLabel="Choose week"
            size="sm"
            value={selectedWeek.weekStart}
            onChange={changeWeek}
            options={weeks.map((week) => ({
              value: week.weekStart,
              label: week.label,
            }))}
          />
        ) : null}
      </div>

      {view === "weekly" && bundle ? (
        <>
          <PlanStatusBanner
            bundle={bundle}
            editable={editable}
            canSubmit={canSubmit}
            supervisorName={supervisor?.name.split(" ")[0] ?? "your supervisor"}
            onSubmit={handleSubmit}
            onRequestChange={() => setApprovalOpen(true)}
          />

          <div className="mt-4 grid gap-4 xl:grid-cols-12">
            <section className="min-w-0 xl:col-span-8" aria-labelledby="week-plan-title">
              <GlassPanel className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="week-plan-title" className="text-sm font-medium text-ink">
                    Week plan
                  </h2>
                  {editable ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => openCreate(todayInWeek(today, selectedWeek))}
                    >
                      <Plus aria-hidden="true" />
                      Add commitment
                    </Button>
                  ) : (
                    <PlanStatusPill status={bundle.status} />
                  )}
                </div>

                <div className="mt-4 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
                  <label htmlFor="weekly-focus" className="text-[11px] text-faint">
                    Weekly focus
                  </label>
                  {editable ? (
                    <input
                      key={`${selectedWeek.weekStart}-${bundle.plan?.weeklyFocus ?? ""}`}
                      id="weekly-focus"
                      defaultValue={bundle.plan?.weeklyFocus ?? ""}
                      onBlur={async (event) => {
                        const next = event.target.value.trim();
                        if (next === (bundle.plan?.weeklyFocus ?? "").trim()) return;
                        const result = await state.updateWeeklyFocus({
                          sprintId: sprint.id,
                          weekStart: selectedWeek.weekStart,
                          weekEnd: selectedWeek.weekEnd,
                          focus: next,
                        });
                        if (!result.ok) {
                          toast.error(result.message ?? "Could not save the weekly focus.");
                        } else {
                          toast.success("Weekly focus saved.");
                        }
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") event.currentTarget.blur();
                      }}
                      placeholder="What do you intend to finish this week?"
                      className={cn(
                        inputClass,
                        "mt-1 h-auto border-transparent bg-transparent px-0 py-0 text-[15px] leading-snug hover:border-transparent focus:border-transparent focus:ring-0",
                      )}
                    />
                  ) : (
                    <p className="mt-1 text-[15px] leading-snug text-ink">
                      {bundle.plan?.weeklyFocus?.trim() || "No weekly focus set."}
                    </p>
                  )}
                </div>

                <div className="mt-3">
                  {eachDay(selectedWeek.weekStart, selectedWeek.weekEnd).map((day) => {
                    const items = bundle.commitments.filter(
                      (commitment) => commitment.scheduledDate === day,
                    );
                    const isToday = day === today;
                    const isPast = day < today;
                    return (
                      <div
                        key={day}
                        className="grid grid-cols-[44px_minmax(0,1fr)] gap-3 border-t border-line py-4 first:border-t-0 sm:grid-cols-[68px_minmax(0,1fr)] sm:gap-4"
                      >
                        <div className="pt-0.5">
                          <p
                            className={cn(
                              "text-[11px] font-medium",
                              isToday ? "text-mint" : "text-faint",
                            )}
                          >
                            {fmtDate(day, "EEE")}
                          </p>
                          <p
                            className={cn(
                              "serif-accent mt-0.5 text-[24px] leading-none",
                              isToday ? "text-mint" : isPast ? "text-muted" : "text-ink",
                            )}
                          >
                            {fmtDate(day, "d")}
                          </p>
                        </div>

                        <div className="min-w-0 space-y-2">
                          {items.length === 0 ? (
                            <div className="flex min-h-[40px] items-center justify-between gap-2">
                              <p className="text-xs text-faint">
                                {editable ? "Nothing planned" : "No commitments."}
                              </p>
                              {editable ? (
                                <button
                                  type="button"
                                  onClick={() => openCreate(day)}
                                  className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                                >
                                  <Plus className="size-3.5" aria-hidden="true" />
                                  Add
                                </button>
                              ) : null}
                            </div>
                          ) : (
                            items.map((commitment) => (
                              <CommitmentCard
                                key={commitment.id}
                                commitment={commitment}
                                editable={editable}
                                onEdit={() => openEdit(commitment)}
                                onDelete={() => handleDelete(commitment)}
                              />
                            ))
                          )}

                          {items.length > 0 && editable ? (
                            <button
                              type="button"
                              onClick={() => openCreate(day)}
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-faint transition-colors hover:bg-tint/[0.05] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                            >
                              <Plus className="size-3" aria-hidden="true" />
                              Add another
                            </button>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </GlassPanel>
            </section>

            <aside className="xl:col-span-4">
              <PlanReadiness
                bundle={bundle}
                editable={editable}
                pendingReflection={pendingReflection}
                onOpenReview={reviewable ? () => updateParams({ review: "1" }) : undefined}
                onRequestChange={() => setApprovalOpen(true)}
              />
            </aside>
          </div>
        </>
      ) : null}

      {view === "sprint" ? <SprintPlanPanel sprint={sprint} userId={user.id} /> : null}

      <CommitmentDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
        commitment={dialogCommitment}
        defaultDate={dialog.defaultDate}
        week={selectedWeek}
        sprintId={sprint.id}
      />

      <WeeklyReviewDialog
        open={reviewOpen && reviewableCount > 0}
        onOpenChange={(open) => {
          if (!open) updateParams({ review: null });
        }}
      />

      <NewApprovalDialog open={approvalOpen} onOpenChange={setApprovalOpen} />
    </>
  );
}

function todayInWeek(today: string, week: SprintWeek): string {
  return today >= week.weekStart && today <= week.weekEnd ? today : week.weekStart;
}

// ---------------------------------------------------------------------------
// Status banner
// ---------------------------------------------------------------------------

function PlanStatusBanner({
  bundle,
  editable,
  canSubmit,
  supervisorName,
  onSubmit,
  onRequestChange,
}: {
  bundle: {
    plan?: WeeklyPlan;
    commitments: Commitment[];
    status: PlanStatus;
  };
  editable: boolean;
  canSubmit: boolean;
  supervisorName: string;
  onSubmit: () => void;
  onRequestChange: () => void;
}) {
  const state = useAppStore();
  const { plan, status, commitments } = bundle;
  const reviewer = getUser(state, plan?.reviewerId);
  const isSubmitted = status === "submitted";
  const isApproved = status === "approved";
  const isChanges = status === "changes_requested";
  const isDraft = status === "draft";

  const title = isApproved
    ? "Approved"
    : isSubmitted
      ? `With ${supervisorName} for review`
      : isChanges
        ? "Changes requested"
        : isDraft
          ? "Draft"
          : "Not started";

  const text = isApproved
    ? `Approved${plan?.reviewedAt ? ` ${relativeTime(plan.reviewedAt, state.demoNow)}` : ""}. This plan is locked.`
    : isSubmitted
      ? `Submitted${plan?.submittedAt ? ` ${relativeTime(plan.submittedAt, state.demoNow)}` : ""}. You can keep moving on the board.`
      : isChanges
        ? "Edit below, then resubmit."
        : isDraft
          ? commitments.length > 0
            ? `${commitments.length} commitment${commitments.length === 1 ? "" : "s"} ready for review.`
            : "Add your first commitment below."
          : "Start with one outcome that matters this week.";

  return (
    <section
      className={cn(
        "mt-4 rounded-[14px] border px-4 py-3.5",
        isApproved
          ? "border-mint/20 bg-mint/[0.04]"
          : isSubmitted
            ? "border-info/20 bg-info/[0.04]"
            : isChanges
              ? "border-amber/25 bg-amber/[0.045]"
              : "border-line bg-tint/[0.03]",
      )}
      aria-label="Plan status"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              isApproved
                ? "bg-mint"
                : isSubmitted
                  ? "bg-info"
                  : isChanges
                    ? "bg-amber"
                    : "bg-faint",
            )}
            aria-hidden="true"
          />
          <h2 className="text-sm font-medium text-ink">{title}</h2>
          <p className="text-xs text-muted">{text}</p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {isApproved ? (
            <>
              <Button variant="ghost" size="sm" onClick={onRequestChange}>
                Request change
              </Button>
            </>
          ) : isSubmitted ? (
            <PlanStatusPill status={status} />
          ) : editable ? (
            <Button variant="primary" size="sm" disabled={!canSubmit} onClick={onSubmit}>
              {isChanges ? "Resubmit" : "Submit for review"}
            </Button>
          ) : null}
        </div>
      </div>

      {(isApproved || isChanges) && plan?.reviewComment ? (
        <p className="mt-3 border-t border-line pt-3 text-xs leading-relaxed text-muted">
          <span className="text-ink">{reviewer?.name.split(" ")[0] ?? supervisorName}:</span>{" "}
          “{plan.reviewComment}”
        </p>
      ) : null}
    </section>
  );
}
// ---------------------------------------------------------------------------
// Commitment card
// ---------------------------------------------------------------------------

function CommitmentCard({
  commitment,
  editable,
  onEdit,
  onDelete,
}: {
  commitment: Commitment;
  editable: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const state = useAppStore();
  const responsibility = state.responsibilities.find(
    (item) => item.id === commitment.responsibilityId,
  );
  return (
    <article className="group rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3 transition-colors hover:border-line-strong">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <PriorityBadge priority={commitment.priority} />
          <span className="text-[11px] text-faint">
            {commitment.effortHours ? `${commitment.effortHours}h` : "No estimate"}
          </span>
          {commitment.carriedFromId ? (
            <span className="text-[11px] text-violet">Carried over</span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {!editable && commitment.reviewOutcome ? (
            <ReviewOutcomePill outcome={commitment.reviewOutcome} short />
          ) : null}
          {editable ? (
            <>
              <button
                type="button"
                onClick={onEdit}
                aria-label={`Edit commitment ${commitment.title}`}
                className="inline-flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-tint/[0.07] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                <Pencil className="size-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onDelete}
                aria-label={`Remove commitment ${commitment.title}`}
                className="inline-flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-coral/10 hover:text-coral focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </>
          ) : null}
        </div>
      </div>

      <p className="mt-1.5 text-[13.5px] font-medium leading-snug text-ink">{commitment.title}</p>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        <span className="text-faint">Outcome: </span>
        {commitment.expectedOutcome}
      </p>
      {commitment.outcomeNote ? (
        <p className="mt-2 text-xs leading-relaxed text-muted">{commitment.outcomeNote}</p>
      ) : null}
      <div className="mt-2">
        {responsibility ? (
          <ResponsibilityChip title={responsibility.title} color={responsibility.color} />
        ) : (
          <span className="text-[11px] text-faint">No responsibility linked</span>
        )}
      </div>
    </article>
  );
}
// ---------------------------------------------------------------------------
// Readiness rail
// ---------------------------------------------------------------------------

function PlanReadiness({
  bundle,
  editable,
  pendingReflection,
  onOpenReview,
  onRequestChange,
}: {
  bundle: {
    plan?: WeeklyPlan;
    commitments: Commitment[];
    status: PlanStatus;
  };
  editable: boolean;
  pendingReflection?: ReturnType<typeof getReviewablePlan>;
  onOpenReview?: () => void;
  onRequestChange: () => void;
}) {
  const { commitments, status } = bundle;
  const hasCommitment = commitments.length > 0;
  const allOutcomes = commitments.every((item) => item.expectedOutcome.trim());
  const allLinked = hasCommitment && commitments.every((item) => item.responsibilityId);
  const totalHours = commitments.reduce((sum, item) => sum + (item.effortHours ?? 0), 0);

  const reflectionRow = pendingReflection && onOpenReview ? (
    <button
      type="button"
      onClick={onOpenReview}
      className="flex w-full items-center justify-between gap-3 border-t border-line pt-3.5 text-left text-xs transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
    >
      <span className="inline-flex items-center gap-2 text-muted">
        <NotebookPen className="size-3.5 text-violet" aria-hidden="true" />
        {pendingReflection.week?.label ?? "Last week"}&apos;s reflection is{" "}
        {pendingReflection.review?.status === "draft" ? "still a draft" : "open"}
      </span>
      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-violet">
        {pendingReflection.review?.status === "draft" ? "Finish" : "Reflect"}
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </span>
    </button>
  ) : null;

  if (!editable) {
    const approved = status === "approved";
    return (
      <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="readiness-title">
        <h2 id="readiness-title" className="text-sm font-medium text-ink">
          {approved ? "Approved plan" : "In review"}
        </h2>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {approved
            ? "This plan is locked. Add ordinary work on the board; request a change for anything significant."
            : "You can keep working while this is reviewed. Task updates don't need approval."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link
            href="/board"
            className={buttonVariants({ variant: "secondary", size: "sm" })}
          >
            Open board
          </Link>
          {approved ? (
            <Button variant="ghost" size="sm" onClick={onRequestChange}>
              Request change
            </Button>
          ) : null}
        </div>
        {reflectionRow ? <div className="mt-4">{reflectionRow}</div> : null}
      </GlassPanel>
    );
  }

  const checks: { label: string; done: boolean; optional?: boolean }[] = [
    { label: "At least one commitment", done: hasCommitment },
    { label: "Every commitment has an outcome", done: hasCommitment && allOutcomes },
    { label: "Linked to a responsibility", done: allLinked, optional: true },
  ];

  return (
    <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="readiness-title">
      <h2 id="readiness-title" className="text-sm font-medium text-ink">
        Before you submit
      </h2>
      <ul className="mt-3 space-y-2.5">
        {checks.map((check) => (
          <li key={check.label} className="flex items-center gap-2.5 text-xs">
            {check.done ? (
              <CheckCircle2 className="size-3.5 shrink-0 text-mint" aria-label="Ready" />
            ) : (
              <Circle
                className={cn(
                  "size-3.5 shrink-0",
                  check.optional ? "text-faint" : "text-amber",
                )}
                aria-label={check.optional ? "Optional" : "Still needed"}
              />
            )}
            <span className={check.done ? "text-ink" : check.optional ? "text-muted" : "text-ink"}>
              {check.label}
              {check.optional ? <span className="ml-1.5 text-faint">optional</span> : null}
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3.5 text-xs">
        <span className="text-faint">Estimated effort</span>
        <span className="font-medium text-ink">
          {totalHours > 0 ? `${totalHours}h` : "Not set"}
        </span>
      </div>
      <p className="mt-2 text-[11px] leading-relaxed text-faint">
        Estimates are for your planning, not a timesheet.
      </p>
      {reflectionRow ? <div className="mt-4">{reflectionRow}</div> : null}
    </GlassPanel>
  );
}
// ---------------------------------------------------------------------------
// Sprint plan
// ---------------------------------------------------------------------------

function SprintPlanPanel({ sprint, userId }: { sprint: Sprint; userId: string }) {
  const state = useAppStore();
  const weeks = getSprintWeeks(sprint);
  const intent = state.sprintIntents.find(
    (item) => item.sprintId === sprint.id && item.userId === userId,
  );
  const [summary, setSummary] = useState(intent?.summary ?? "");
  const [milestones, setMilestones] = useState<SprintMilestone[]>(
    () => intent?.milestones.map((item) => ({ ...item })) ?? [],
  );
  const clean = (summaryValue: string, items: SprintMilestone[]) =>
    JSON.stringify({
      summary: summaryValue.trim(),
      milestones: items
        .map((item) => ({
          title: item.title.trim(),
          weekStart: item.weekStart,
          done: item.done,
        }))
        .filter((item) => item.title),
    });
  const [savedSnapshot, setSavedSnapshot] = useState(() =>
    clean(intent?.summary ?? "", intent?.milestones ?? []),
  );
  const snapshot = clean(summary, milestones);
  const dirty = snapshot !== savedSnapshot;
  const objectives = getObjectiveRows(state, sprint);

  const addMilestone = (weekStart: string) => {
    setMilestones((current) => [
      ...current,
      { id: newId("ms"), title: "", weekStart, done: false },
    ]);
  };

  const updateMilestone = (id: string, patch: Partial<SprintMilestone>) => {
    setMilestones((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const removeMilestone = (id: string) => {
    setMilestones((current) => current.filter((item) => item.id !== id));
  };

  const save = async () => {
    const cleaned = milestones.map((item) => ({ ...item, title: item.title.trim() })).filter((item) => item.title);
    const result = await state.saveSprintIntent({
      sprintId: sprint.id,
      summary,
      milestones: cleaned.map((item) => ({
        id: item.id,
        title: item.title,
        weekStart: item.weekStart,
        done: item.done,
      })),
    });
    if (!result.ok) {
      toast.error(result.message ?? "Could not save the sprint plan.");
      return;
    }
    setSummary(summary.trim());
    setMilestones(cleaned);
    setSavedSnapshot(
      JSON.stringify({
        summary: summary.trim(),
        milestones: cleaned.map((item) => ({
          title: item.title,
          weekStart: item.weekStart,
          done: item.done,
        })),
      }),
    );
    toast.success("Sprint intention saved.");
  };

  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-12">
      <GlassPanel as="section" className="p-5 sm:p-6 xl:col-span-8" aria-labelledby="sprint-intent-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p id="sprint-intent-title" className="eyebrow text-mint">
              Sprint plan · {sprint.code}
            </p>
            <h2 className="serif-accent mt-2 text-[28px] leading-[1.08] text-ink">
              What do you intend to reach by the end?
            </h2>
            <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted">
              Two or three milestones are plenty. They are outcomes you are aiming for, not a
              task list — the weekly plan is where the day-to-day lives.
            </p>
          </div>
          {intent?.updatedAt ? (
            <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
              Last saved {relativeTime(intent.updatedAt, state.demoNow)}
            </span>
          ) : null}
        </div>

        <div className="mt-5">
          <label htmlFor="sprint-intent-summary" className="text-xs font-medium text-ink">
            Sprint intention
          </label>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">
            One or two sentences in your own words. What will be meaningfully better because of
            your part of this sprint?
          </p>
          <Textarea
            id="sprint-intent-summary"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
            placeholder="e.g. Build the council directory and leave the frontend foundation sturdier than I found it."
            className="mt-2.5 min-h-24 text-[13px]"
          />
        </div>

        <div className="mt-6 space-y-5">
          {weeks.map((week) => {
            const weekMilestones = milestones.filter(
              (milestone) => milestone.weekStart === week.weekStart,
            );
            return (
              <div key={week.weekStart}>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-baseline gap-2.5">
                    <h3 className="text-[13px] font-medium text-ink">{week.label}</h3>
                    <span className="font-mono text-[10px] text-faint">
                      {formatDateRange(week.weekStart, week.weekEnd)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => addMilestone(week.weekStart)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                  >
                    <Plus className="size-3.5" aria-hidden="true" />
                    Add milestone
                  </button>
                </div>
                <div className="mt-2.5 space-y-2">
                  {weekMilestones.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => addMilestone(week.weekStart)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-line py-3 text-xs text-faint transition-colors hover:border-line-strong hover:bg-tint/[0.035] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Add a milestone for {week.label}
                    </button>
                  ) : (
                    weekMilestones.map((milestone) => (
                      <div
                        key={milestone.id}
                        className="flex items-center gap-2.5 rounded-xl border border-line bg-tint/[0.03] px-3 py-2"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            updateMilestone(milestone.id, { done: !milestone.done })
                          }
                          aria-pressed={milestone.done}
                          aria-label={
                            milestone.done
                              ? `Mark milestone not done: ${milestone.title || "untitled"}`
                              : `Mark milestone done: ${milestone.title || "untitled"}`
                          }
                          className={cn(
                            "inline-flex size-4.5 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
                            milestone.done
                              ? "border-mint/60 bg-mint text-accent-contrast"
                              : "border-line-strong text-transparent hover:border-muted",
                          )}
                        >
                          <CheckCircle2 className="size-3" aria-hidden="true" />
                        </button>
                        <label htmlFor={`milestone-${milestone.id}`} className="sr-only">
                          Milestone title
                        </label>
                        <input
                          id={`milestone-${milestone.id}`}
                          value={milestone.title}
                          onChange={(event) =>
                            updateMilestone(milestone.id, { title: event.target.value })
                          }
                          placeholder="Describe the outcome you intend to reach"
                          className={cn(
                            inputClass,
                            "h-8 flex-1 border-transparent bg-transparent px-1.5 text-xs",
                            milestone.done && "text-muted line-through decoration-faint/50",
                          )}
                        />
                        <button
                          type="button"
                          onClick={() => removeMilestone(milestone.id)}
                          aria-label={`Remove milestone ${milestone.title || "untitled"}`}
                          className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-coral/10 hover:text-coral focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-relaxed text-faint">
            {dirty ? "You have unsaved changes." : "Saved automatically? No — just when you say so."}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={!dirty}
              onClick={() => {
                setSummary(intent?.summary ?? "");
                setMilestones(intent?.milestones.map((item) => ({ ...item })) ?? []);
              }}
            >
              Discard changes
            </Button>
            <Button variant="primary" size="sm" disabled={!dirty} onClick={save}>
              <Save aria-hidden="true" />
              Save sprint plan
            </Button>
          </div>
        </div>
      </GlassPanel>

      <aside className="space-y-4 xl:col-span-4">
        <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="sprint-objectives-title">
          <p id="sprint-objectives-title" className="eyebrow">
            Shared objectives
          </p>
          <h2 className="mt-1.5 text-sm font-medium leading-snug text-ink">
            {sprint.code} destinations
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-muted">
            Your lead defined these. Your sprint intention is how your part connects to them.
          </p>
          <ul className="mt-4 space-y-3.5">
            {objectives.map((row) => (
              <li key={row.objective.id}>
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs leading-snug text-ink">{row.objective.title}</p>
                  <span className="shrink-0 font-mono text-[10px] text-faint">
                    {row.progress}%
                  </span>
                </div>
                <Progress
                  value={row.progress}
                  size="sm"
                  tone={
                    row.status === "done"
                      ? "mint"
                      : row.status === "at_risk"
                        ? "coral"
                        : row.status === "on_track"
                          ? "sky"
                          : "amber"
                  }
                  className="mt-2"
                  label={`${row.objective.title} progress`}
                />
              </li>
            ))}
          </ul>
        </GlassPanel>

        <GlassPanel as="section" className="p-5">
          <p className="eyebrow">A useful test</p>
          <p className="mt-2.5 text-xs leading-relaxed text-muted">
            If a milestone sounds like a task, ask what becomes true when the work is finished.
            &ldquo;Directory page shipped&rdquo; is a task. &ldquo;A student can find their
            portfolio lead in under a minute&rdquo; is a destination.
          </p>
        </GlassPanel>
      </aside>
    </div>
  );
}
