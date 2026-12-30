"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  Clock,
  CornerDownRight,
  FileClock,
  History,
  MessageSquare,
  Plus,
  Send,
  ShieldCheck,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import {
  ApprovalStatusPill,
  PlanStatusPill,
  PriorityBadge,
  ResponsibilityChip,
  TonePill,
} from "@/components/common/Meta";
import { NewApprovalDialog } from "@/components/approvals/NewApprovalDialog";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import { Textarea } from "@/components/ui/input";
import {
  getActiveSprint,
  getApprovalHistory,
  getCommitmentsForPlan,
  getCurrentUser,
  getCurrentWeek,
  getDevelopers,
  getPlan,
  getPlanParticipation,
  getPlanStatus,
  getPrimarySupervisor,
  getResponsibilitiesForUser,
  getSprintWeeks,
  getTask,
  getTeamSprintIds,
  getUser,
} from "@/lib/domain";
import {
  APPROVAL_ACTION_LABELS,
  APPROVAL_KIND_LABELS,
  TASK_STATUS_META,
  fmtDate,
  fmtDateTime,
  formatDateRange,
  relativeTime,
} from "@/lib/format";
import { can } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type {
  Approval,
  ApprovalKind,
  Commitment,
  GoalTone,
  PlanStatus,
  Role,
  Sprint,
  User,
  WeeklyPlan,
} from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

type ApprovalsTab = "plans" | "requests" | "history";

const TAB_VALUES: ApprovalsTab[] = ["plans", "requests", "history"];

const KIND_TONE: Record<ApprovalKind, GoalTone> = {
  scope_change: "amber",
  new_feature: "mint",
  architecture: "sky",
  cost: "violet",
  production: "coral",
};

function defaultTabFor(role: Role): ApprovalsTab {
  if (can(role, "review_plans") || can(role, "decide_approvals")) return "plans";
  return "requests";
}

export function ApprovalsView() {
  const state = useAppStore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const user = getCurrentUser(state);
  const isReviewerView =
    can(user.role, "review_plans") || can(user.role, "decide_approvals");
  const ownOnlyView = !isReviewerView;
  const activeSprint = getActiveSprint(state);
  const weeks = useMemo(() => getSprintWeeks(activeSprint), [activeSprint]);
  const currentWeek = getCurrentWeek(activeSprint, state.demoNow);
  const defaultTab = defaultTabFor(user.role);

  const tabParam = searchParams.get("tab");
  const tab: ApprovalsTab = TAB_VALUES.includes(tabParam as ApprovalsTab)
    ? (tabParam as ApprovalsTab)
    : defaultTab;
  const idParam = searchParams.get("id");
  const newParam = searchParams.get("new") === "1";
  const taskParam = searchParams.get("task");

  const [planWeekStart, setPlanWeekStart] = useState(
    currentWeek?.weekStart ?? weeks[0]?.weekStart ?? "",
  );
  const [reviseApprovalId, setReviseApprovalId] = useState<string | null>(null);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null) params.delete(key);
        else params.set(key, value);
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const planWeek =
    weeks.find((week) => week.weekStart === planWeekStart) ??
    currentWeek ??
    weeks[0];

  const supervisor = getPrimarySupervisor(state);

  const pendingPlans = activeSprint
    ? state.plans.filter(
        (plan) =>
          plan.sprintId === activeSprint.id &&
          plan.status === "submitted" &&
          plan.weekStart === currentWeek?.weekStart,
      )
    : [];
  const teamSprintIds = getTeamSprintIds(state);
  const pendingApprovals = state.approvals.filter(
    (approval) =>
      approval.status === "pending" && teamSprintIds.has(approval.sprintId),
  );
  const ownChanges = state.plans.filter(
    (plan) => plan.userId === user.id && plan.status === "changes_requested",
  ).length;
  const ownOpenApprovals = state.approvals.filter(
    (approval) =>
      approval.requesterId === user.id &&
      teamSprintIds.has(approval.sprintId) &&
      ["pending", "changes_requested"].includes(approval.status),
  ).length;

  const pendingPlanCount = pendingPlans.filter(
    (plan) => plan.userId !== user.id,
  ).length;
  const pendingRequestCount = pendingApprovals.filter(
    (approval) => approval.requesterId !== user.id,
  ).length;
  const plansActionCount = ownOnlyView ? ownChanges : pendingPlanCount;
  const requestsActionCount = ownOnlyView ? ownOpenApprovals : pendingRequestCount;
  const headerDescription = ownOnlyView
    ? "Your plans, requests, and decisions."
    : "Review team plans and decide approval requests. You never review your own.";

  const openNewRequest = () => {
    setReviseApprovalId(null);
    updateParams({ tab: "requests", new: "1", id: null, task: null });
  };

  if (!activeSprint) {
    return (
      <>
        <PageHeader
          eyebrow="Approvals & reviews"
          title="Nothing to review yet."
          description={headerDescription}
        />
        <GlassPanel className="">
          <EmptyState
            icon={ClipboardIcon}
            title="No active sprint"
            description="Plans and approval requests will appear here once a sprint is under way."
            action={
              can(user.role, "manage_sprints") ? (
                <Link href="/board?newSprint=1" className={buttonVariants({ variant: "primary", size: "sm" })}>
                  Create a sprint
                </Link>
              ) : undefined
            }
          />
        </GlassPanel>
      </>
    );
  }

  const reviseApproval = reviseApprovalId
    ? state.approvals.find((approval) => approval.id === reviseApprovalId)
    : undefined;
  const newDialogOpen = newParam && can(user.role, "create_approval_requests");

  const plansQueueLabel = ownOnlyView
    ? ownChanges > 0
      ? `${ownChanges} plan${ownChanges === 1 ? "" : "s"} need your attention`
      : "No changes requested"
    : `${pendingPlanCount} plan${pendingPlanCount === 1 ? "" : "s"} awaiting your review`;
  const requestsQueueLabel = ownOnlyView
    ? `${ownOpenApprovals} request${ownOpenApprovals === 1 ? "" : "s"} in flight`
    : `${pendingRequestCount} pending decision${pendingRequestCount === 1 ? "" : "s"}`;

  return (
    <>
      <PageHeader
        eyebrow={`${activeSprint.code} · ${currentWeek?.label ?? "Sprint"}`}
        title="Approvals"
        description={headerDescription}
        actions={
          can(user.role, "create_approval_requests") ? (
            <Button variant="primary" onClick={openNewRequest}>
              <Plus aria-hidden="true" />
              New approval request
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          ariaLabel="Approvals sections"
          value={tab}
          onChange={(next) =>
            updateParams({ tab: next, id: null, new: null, task: null })
          }
          options={[
            {
              value: "plans",
              label: "Weekly plans",
              count: plansActionCount > 0 ? plansActionCount : undefined,
            },
            {
              value: "requests",
              label: "Approval requests",
              count: requestsActionCount > 0 ? requestsActionCount : undefined,
            },
            {
              value: "history",
              label: "History",
            },
          ]}
        />
        <p className="font-mono text-[10px] text-faint">
          {tab === "plans"
            ? plansQueueLabel
            : tab === "requests"
              ? requestsQueueLabel
              : "Who decided what, and why"}
        </p>
      </div>

      {tab === "plans" ? (
        <PlansTab
          sprint={activeSprint}
          weeks={weeks}
          user={user}
          supervisor={supervisor}
          week={planWeek}
          idParam={idParam}
          onWeekChange={(weekStart) => {
            setPlanWeekStart(weekStart);
            updateParams({ tab: "plans", id: null });
          }}
          onSelect={(planId) => updateParams({ tab: "plans", id: planId })}
        />
      ) : null}

      {tab === "requests" ? (
        <RequestsTab
          user={user}
          supervisor={supervisor}
          idParam={idParam}
          onSelect={(approvalId) =>
            updateParams({ tab: "requests", id: approvalId, new: null, task: null })
          }
          onNew={openNewRequest}
          onRevise={(approval) => {
            setReviseApprovalId(approval.id);
            updateParams({ tab: "requests", new: "1", id: null });
          }}
        />
      ) : null}

      {tab === "history" ? <HistoryTab role={user.role} /> : null}

      <NewApprovalDialog
        open={newDialogOpen}
        onOpenChange={(open) => {
          if (!open) {
            setReviseApprovalId(null);
            updateParams({ new: null, task: null });
          }
        }}
        prefillTaskId={taskParam}
        prefillApproval={reviseApproval}
        onCreated={(approvalId) => {
          setReviseApprovalId(null);
          updateParams({ tab: "requests", id: approvalId, new: null, task: null });
        }}
      />
    </>
  );
}

const ClipboardIcon = FileClock;

// ---------------------------------------------------------------------------
// Weekly plans
// ---------------------------------------------------------------------------

interface PlanEntry {
  plan: WeeklyPlan;
  developer: User;
  commitments: Commitment[];
  status: PlanStatus;
  weekLabel: string;
}

function PlansTab({
  sprint,
  weeks,
  user,
  supervisor,
  week,
  idParam,
  onWeekChange,
  onSelect,
}: {
  sprint: Sprint;
  weeks: ReturnType<typeof getSprintWeeks>;
  user: User;
  supervisor?: User;
  week?: ReturnType<typeof getSprintWeeks>[number];
  idParam: string | null;
  onWeekChange: (weekStart: string) => void;
  onSelect: (planId: string) => void;
}) {
  const state = useAppStore();
  const developers = getDevelopers(state);
  const idPlan = idParam ? state.plans.find((plan) => plan.id === idParam) : undefined;
  const idWeek = idPlan
    ? weeks.find((item) => item.weekStart === idPlan.weekStart)
    : undefined;
  const selectedWeek = idWeek && idPlan?.sprintId === sprint.id ? idWeek : week;
  const isReviewerView =
    can(user.role, "review_plans") || can(user.role, "decide_approvals");

  const entries = useMemo(() => {
    if (!selectedWeek) return [] as PlanEntry[];
    const result: PlanEntry[] = [];
    for (const developer of developers) {
      const plan = getPlan(state, developer.id, sprint.id, selectedWeek.weekStart);
      if (!plan) continue;
      const commitments = getCommitmentsForPlan(state, plan.id);
      const status = getPlanStatus(plan, commitments);
      if (!isReviewerView) {
        if (developer.id !== user.id) continue;
      } else if (!["submitted", "changes_requested", "approved"].includes(status)) {
        continue;
      }
      result.push({
        plan,
        developer,
        commitments,
        status,
        weekLabel: selectedWeek.label,
      });
    }
    return result.sort((a, b) => {
      const rank: Record<string, number> = { submitted: 0, changes_requested: 1, approved: 2 };
      return (
        (rank[a.status] ?? 3) - (rank[b.status] ?? 3) ||
        (b.plan.submittedAt ?? "").localeCompare(a.plan.submittedAt ?? "")
      );
    });
  }, [state, developers, sprint.id, selectedWeek, user.id, isReviewerView]);

  const idEntry = useMemo(() => {
    if (!idPlan || idPlan.sprintId !== sprint.id) return undefined;
    if (!isReviewerView && idPlan.userId !== user.id) return undefined;
    if (selectedWeek && idPlan.weekStart !== selectedWeek.weekStart) return undefined;
    const developer = getUser(state, idPlan.userId);
    if (!developer) return undefined;
    const commitments = getCommitmentsForPlan(state, idPlan.id);
    return {
      plan: idPlan,
      developer,
      commitments,
      status: getPlanStatus(idPlan, commitments),
      weekLabel: selectedWeek?.label ?? "Week",
    } satisfies PlanEntry;
  }, [idPlan, sprint.id, isReviewerView, user.id, selectedWeek, state]);

  const selected = entries.find((entry) => entry.plan.id === idParam) ?? idEntry ?? entries[0];

  const participation = selectedWeek
    ? getPlanParticipation(state, sprint.id, selectedWeek.weekStart)
    : undefined;
  const notSubmitted = selectedWeek
    ? developers.filter((developer) => {
        const plan = getPlan(state, developer.id, sprint.id, selectedWeek.weekStart);
        const status = getPlanStatus(plan, getCommitmentsForPlan(state, plan?.id));
        return ["not_started", "draft"].includes(status);
      })
    : [];

  if (!selectedWeek) {
    return (
      <GlassPanel className="mt-4">
        <EmptyState
          icon={CalendarDays}
          title="No planning weeks yet"
          description="This sprint does not have a week to plan for."
        />
      </GlassPanel>
    );
  }

  return (
    <div className="mt-4">
      <GlassPanel className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-faint">
            Week
          </span>
          <Segmented
            ariaLabel="Plan week"
            size="sm"
            value={selectedWeek.weekStart}
            onChange={onWeekChange}
            options={weeks.map((item) => ({ value: item.weekStart, label: item.label }))}
          />
          <span className="font-mono text-[10px] text-faint">
            {formatDateRange(selectedWeek.weekStart, selectedWeek.weekEnd)}
          </span>
        </div>
        <p className="text-[11.5px] leading-relaxed text-muted">
          {!isReviewerView
            ? "This is your plan as it stands and the feedback attached to it."
            : participation
              ? `${participation.submitted} of ${participation.total} developers submitted · ${participation.approved} approved · ${notSubmitted.length} not yet submitted`
              : null}
        </p>
      </GlassPanel>

      <div className="mt-4 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
        {/* List */}
        <GlassPanel as="aside" className="h-fit p-3">
          <div className="flex items-center justify-between gap-2 px-1.5 pb-2 pt-1">
            <p className="eyebrow">
              {!isReviewerView ? "Your plan" : "Submitted plans"}
            </p>
            <span className="font-mono text-[10px] text-faint">{entries.length}</span>
          </div>

          {entries.length === 0 ? (
            <p className="rounded-xl border border-dashed border-line px-3 py-4 text-[11.5px] leading-relaxed text-faint">
              {!isReviewerView
                ? `No plan has been started for ${selectedWeek.label} yet.`
                : `No plans were submitted for ${selectedWeek.label}.`}
            </p>
          ) : (
            <ul className="space-y-1">
              {entries.map((entry) => {
                const active = selected?.plan.id === entry.plan.id;
                return (
                  <li key={entry.plan.id}>
                    <button
                      type="button"
                      onClick={() => onSelect(entry.plan.id)}
                      className={cn(
                        "flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
                        active
                          ? "border-mint/25 bg-mint/[0.065]"
                          : "border-transparent hover:border-line hover:bg-tint/[0.04]",
                      )}
                    >
                      <Avatar
                        name={entry.developer.name}
                        tone={entry.developer.avatarTone}
                        size="sm"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate text-[13px] font-medium text-ink">
                            {entry.developer.name}
                          </span>
                          {active ? (
                            <ChevronRight className="size-3.5 shrink-0 text-mint" aria-hidden="true" />
                          ) : null}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5">
                          <PlanStatusPill status={entry.status} className="text-[9px]" />
                        </span>
                        <span className="mt-1.5 block font-mono text-[10px] text-faint">
                          {entry.commitments.length} commitment
                          {entry.commitments.length === 1 ? "" : "s"}
                          {entry.plan.submittedAt
                            ? ` · ${relativeTime(entry.plan.submittedAt, state.demoNow)}`
                            : ""}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {isReviewerView && notSubmitted.length > 0 ? (
            <div className="mt-2 border-t border-line px-1.5 pb-1 pt-3">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-faint">
                Not yet submitted · {notSubmitted.length}
              </p>
              <ul className="mt-2 space-y-1.5">
                {notSubmitted.map((developer) => {
                  const plan = getPlan(state, developer.id, sprint.id, selectedWeek.weekStart);
                  const status = getPlanStatus(
                    plan,
                    getCommitmentsForPlan(state, plan?.id),
                  );
                  return (
                    <li
                      key={developer.id}
                      className="flex items-center gap-2 rounded-lg px-1 py-1"
                    >
                      <Avatar
                        name={developer.name}
                        tone={developer.avatarTone}
                        size="xs"
                      />
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-muted">
                        {developer.name}
                      </span>
                      <PlanStatusPill status={status} className="text-[9px]" />
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2.5 text-[11px] leading-relaxed text-faint">
                Not submitted is not the same as not working. Ask before assuming.
              </p>
            </div>
          ) : null}
        </GlassPanel>

        {/* Detail */}
        {selected ? (
          <PlanReviewDetail
            key={`${selected.plan.id}:${selected.status}`}
            entry={selected}
            sprint={sprint}
            user={user}
            supervisor={supervisor}
          />
        ) : (
          <GlassPanel className="">
            <EmptyState
              icon={ClipboardIcon}
              title={
                !isReviewerView
                  ? `No plan for ${selectedWeek.label} yet`
                  : `Nothing to review in ${selectedWeek.label}`
              }
              description={
                !isReviewerView
                  ? "Start shaping your commitments. Once you submit, the plan and your lead's feedback will live here."
                  : "Submitted plans will appear here. The “Not yet submitted” list is a nudge, not a verdict."
              }
              action={
                !isReviewerView ? (
                  <Link
                    href={`/planning?week=${selectedWeek.weekStart}`}
                    className={buttonVariants({ variant: "primary", size: "sm" })}
                  >
                    Open my planning
                    <ArrowRight aria-hidden="true" />
                  </Link>
                ) : undefined
              }
            />
          </GlassPanel>
        )}
      </div>
    </div>
  );
}

function PlanReviewDetail({
  entry,
  sprint,
  user,
  supervisor,
}: {
  entry: PlanEntry;
  sprint: Sprint;
  user: User;
  supervisor?: User;
}) {
  const state = useAppStore();
  const { plan, developer, commitments, status, weekLabel } = entry;
  const reviewer = getUser(state, plan.reviewerId);
  const responsibility = getResponsibilitiesForUser(state, developer.id, sprint.id)[0];
  const isOwnPlan = plan.userId === user.id;
  const canReview =
    can(user.role, "review_plans") && !isOwnPlan && plan.status === "submitted";
  const ownPlanWaiting =
    can(user.role, "review_plans") && isOwnPlan && plan.status === "submitted";
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const days = Array.from(new Set(commitments.map((item) => item.scheduledDate))).sort();

  const decide = async (decision: "approved" | "changes_requested") => {
    if (decision === "changes_requested" && !comment.trim()) {
      setError("Add a specific note so the developer knows what to adjust. Kind and clear beats vague.");
      return;
    }
    const result = await state.reviewWeeklyPlan(plan.id, decision, comment);
    if (!result.ok) {
      setError(result.message ?? "Could not record the review.");
      return;
    }
    toast.success(result.message ?? "Review recorded.");
    setComment("");
    setError("");
  };

  return (
    <GlassPanel as="section" className="p-5 sm:p-6" aria-label={`${developer.name}'s ${weekLabel} plan`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3.5">
          <Avatar name={developer.name} tone={developer.avatarTone} size="lg" />
          <div className="min-w-0">
            <p className="eyebrow">
              {weekLabel} plan · {formatDateRange(plan.weekStart, plan.weekEnd)}
            </p>
            <h2 className="serif-accent mt-1.5 text-[28px] leading-[1.08] text-ink">
              {developer.name}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {responsibility ? responsibility.title : developer.title}
              {plan.submittedAt
                ? ` · submitted ${fmtDateTime(plan.submittedAt, "d MMM · HH:mm")}`
                : " · not submitted yet"}
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <PlanStatusPill status={status} />
          {plan.reviewedAt ? (
            <span className="font-mono text-[9.5px] text-faint">
              {reviewer?.name.split(" ")[0] ?? "Lead"} · {relativeTime(plan.reviewedAt, state.demoNow)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-tint/[0.03] p-4">
        <p className="eyebrow">Weekly focus</p>
        <p className="mt-2 text-[14px] leading-relaxed text-ink">
          {plan.weeklyFocus?.trim() || "No weekly focus statement was written."}
        </p>
      </div>

      <div className="mt-5">
        <div className="flex items-baseline justify-between gap-3">
          <p className="eyebrow">Commitments</p>
          <span className="font-mono text-[10px] text-faint">
            {commitments.length} · {commitments.reduce((sum, item) => sum + (item.effortHours ?? 0), 0)}h estimated
          </span>
        </div>
        {commitments.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-line px-3.5 py-4 text-xs text-faint">
            No commitments have been added yet.
          </p>
        ) : (
          <div className="mt-3 space-y-4">
            {days.map((day) => (
              <div key={day}>
                <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-faint">
                  {fmtDate(day, "EEEE d MMM")}
                </p>
                <div className="mt-2 space-y-2">
                  {commitments
                    .filter((item) => item.scheduledDate === day)
                    .map((commitment) => {
                      const linkedResponsibility = state.responsibilities.find(
                        (item) => item.id === commitment.responsibilityId,
                      );
                      return (
                        <article
                          key={commitment.id}
                          className="rounded-xl border border-line bg-tint/[0.025] p-3.5"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <PriorityBadge priority={commitment.priority} />
                              {commitment.effortHours ? (
                                <span className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-faint">
                                  {commitment.effortHours}h
                                </span>
                              ) : null}
                              {commitment.carriedFromId ? (
                                <span className="font-mono text-[9px] uppercase tracking-[0.07em] text-violet">
                                  Carried from previous week
                                </span>
                              ) : null}
                            </div>
                            {commitment.reviewOutcome ? (
                              <span
                                className={cn(
                                  "rounded-full border px-2 py-0.5 font-mono text-[9.5px] uppercase leading-none tracking-[0.07em]",
                                  commitment.reviewOutcome === "completed"
                                    ? "border-mint/25 bg-mint/10 text-mint"
                                    : commitment.reviewOutcome === "partial"
                                      ? "border-amber/25 bg-amber/10 text-amber"
                                      : "border-coral/25 bg-coral/10 text-coral",
                                )}
                              >
                                {commitment.reviewOutcome === "completed"
                                  ? "Completed"
                                  : commitment.reviewOutcome === "partial"
                                    ? "Partly completed"
                                    : "Not completed"}
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-2 text-[13.5px] font-medium leading-snug text-ink">
                            {commitment.title}
                          </p>
                          <p className="mt-1.5 text-xs leading-relaxed text-muted">
                            <span className="font-mono text-[9.5px] uppercase tracking-[0.07em] text-faint">
                              Outcome ·{" "}
                            </span>
                            {commitment.expectedOutcome}
                          </p>
                          {commitment.outcomeNote ? (
                            <p className="mt-2 rounded-lg border border-line bg-tint/[0.03] px-3 py-2 text-xs leading-relaxed text-muted">
                              {commitment.outcomeNote}
                            </p>
                          ) : null}
                          {linkedResponsibility ? (
                            <div className="mt-2.5">
                              <ResponsibilityChip
                                title={linkedResponsibility.title}
                                color={linkedResponsibility.color}
                              />
                            </div>
                          ) : null}
                        </article>
                      );
                    })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {plan.reviewedAt && plan.reviewComment ? (
        <div className="mt-5 rounded-2xl border border-line bg-tint/[0.035] p-4">
          <p className="eyebrow">{reviewer?.name.split(" ")[0] ?? "Reviewer"}&apos;s note</p>
          <blockquote className="mt-2 text-[13.5px] leading-relaxed text-ink">
            “{plan.reviewComment}”
          </blockquote>
          <p className="mt-2 font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
            {reviewer?.name ?? "Reviewer"} · {plan.reviewedAt ? fmtDateTime(plan.reviewedAt, "d MMM · HH:mm") : ""}
          </p>
        </div>
      ) : null}

      {canReview ? (
        <form
          className="mt-5 rounded-2xl border border-mint/20 bg-mint/[0.035] p-4"
          onSubmit={(event) => {
            event.preventDefault();
            decide("approved");
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow text-mint">Your review</p>
              <h3 className="mt-1.5 text-sm font-medium text-ink">
                Does this plan align with {sprint.code} and {developer.name.split(" ")[0]}&apos;s responsibility?
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                Approve the direction, not every implementation step. If something needs to be
                clearer, say exactly what and why.
              </p>
            </div>
          </div>
          <label htmlFor="plan-review-comment" className="sr-only">
            Feedback for {developer.name}
          </label>
          <Textarea
            id="plan-review-comment"
            value={comment}
            onChange={(event) => {
              setComment(event.target.value);
              if (error) setError("");
            }}
            placeholder={`Feedback for ${developer.name.split(" ")[0]}… (required if requesting changes)`}
            className="mt-3 min-h-24 border-mint/15 bg-canvas/50"
          />
          {error ? (
            <p role="alert" className="mt-2 text-xs leading-relaxed text-coral">
              {error}
            </p>
          ) : null}
          <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-relaxed text-faint">
              Approval unlocks nothing extra — it just confirms the plan is aligned. The developer
              keeps owning the how.
            </p>
            <div className="flex shrink-0 flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="border-amber/30 bg-amber/[0.06] text-amber hover:border-amber/50 hover:bg-amber/[0.1]"
                onClick={() => decide("changes_requested")}
              >
                Request changes
              </Button>
              <Button type="submit" variant="primary" size="sm">
                <CheckCircle2 aria-hidden="true" />
                Approve plan
              </Button>
            </div>
          </div>
        </form>
      ) : null}

      {ownPlanWaiting ? (
        <div className="mt-5 rounded-2xl border border-line bg-tint/[0.035] p-4 text-xs leading-relaxed text-muted">
          <span className="font-medium text-ink">Your own plan is waiting for another reviewer.</span>{" "}
          A supervisor or another lead developer must approve it; you cannot review your own
          plan.
        </div>
      ) : null}

      {isOwnPlan && plan.status === "changes_requested" ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-amber/25 bg-amber/[0.055] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-muted">
              <span className="font-medium text-ink">Your move.</span> Make the outcome concrete,
              then resubmit. You do not need to rewrite the whole plan.
            </p>
          </div>
          <Link
            href={`/planning?week=${plan.weekStart}`}
            className={cn(buttonVariants({ variant: "primary", size: "sm" }), "shrink-0 justify-center")}
          >
            Revise my plan
            <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      ) : null}

      {isOwnPlan && ["draft", "not_started", "submitted"].includes(plan.status) ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-line bg-tint/[0.035] p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-relaxed text-muted">
            {plan.status === "submitted"
              ? `${supervisor?.name.split(" ")[0] ?? "Your supervisor"} has your plan. You can keep moving on the board while it is reviewed.`
              : "This plan is still yours to shape. Once submitted, it waits here for review."}
          </p>
          <Link
            href={`/planning?week=${plan.weekStart}`}
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "shrink-0 justify-center")}
          >
            {plan.status === "submitted" ? "Open my plan" : "Continue planning"}
            <ArrowRight aria-hidden="true" />
          </Link>
        </div>
      ) : null}
    </GlassPanel>
  );
}

// ---------------------------------------------------------------------------
// Approval requests
// ---------------------------------------------------------------------------

function RequestsTab({
  user,
  supervisor,
  idParam,
  onSelect,
  onNew,
  onRevise,
}: {
  user: User;
  supervisor?: User;
  idParam: string | null;
  onSelect: (approvalId: string) => void;
  onNew: () => void;
  onRevise: (approval: Approval) => void;
}) {
  const state = useAppStore();
  const isReviewerView =
    can(user.role, "review_plans") || can(user.role, "decide_approvals");
  const canCreateRequest = can(user.role, "create_approval_requests");
  const approvals = useMemo(() => {
    const teamSprintIds = getTeamSprintIds(state);
    const scoped = state.approvals.filter(
      (approval) =>
        teamSprintIds.has(approval.sprintId) &&
        (isReviewerView ? true : approval.requesterId === user.id),
    );
    const rank: Record<string, number> = {
      pending: 0,
      changes_requested: 1,
      approved: 2,
      rejected: 3,
    };
    return [...scoped].sort(
      (a, b) =>
        (rank[a.status] ?? 9) - (rank[b.status] ?? 9) ||
        b.submittedAt.localeCompare(a.submittedAt),
    );
  }, [state, user.id, isReviewerView]);

  const selected =
    approvals.find((approval) => approval.id === idParam) ?? approvals[0];

  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <GlassPanel as="aside" className="h-fit p-3">
        <div className="flex items-center justify-between gap-2 px-1.5 pb-2 pt-1">
          <p className="eyebrow">All requests</p>
          <span className="font-mono text-[10px] text-faint">{approvals.length}</span>
        </div>

        {canCreateRequest ? (
          <Button variant="secondary" size="sm" className="mb-2 w-full" onClick={onNew}>
            <Plus aria-hidden="true" />
            New approval request
          </Button>
        ) : null}

        {approvals.length === 0 ? (
          <p className="rounded-xl border border-dashed border-line px-3 py-4 text-[11.5px] leading-relaxed text-faint">
            No approval requests have been raised in this sprint yet. Most work never comes
            here; use a request only for scope, architecture, cost, production risk, or a
            significant new feature.
          </p>
        ) : (
          <ul className="space-y-1">
            {approvals.map((approval) => {
              const requester = getUser(state, approval.requesterId);
              const active = selected?.id === approval.id;
              return (
                <li key={approval.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(approval.id)}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-xl border px-2.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
                      active
                        ? "border-mint/25 bg-mint/[0.065]"
                        : "border-transparent hover:border-line hover:bg-tint/[0.04]",
                    )}
                  >
                    {requester ? (
                      <Avatar
                        name={requester.name}
                        tone={requester.avatarTone}
                        size="sm"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
                          {APPROVAL_KIND_LABELS[approval.kind]}
                        </span>
                        {active ? (
                          <ChevronRight className="size-3.5 shrink-0 text-mint" aria-hidden="true" />
                        ) : null}
                      </span>
                      <span className="mt-1 block text-[12.5px] font-medium leading-snug text-ink">
                        {approval.title}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        <ApprovalStatusPill status={approval.status} className="text-[9px]" />
                        <span className="font-mono text-[9.5px] text-faint">
                          {relativeTime(approval.submittedAt, state.demoNow)}
                        </span>
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </GlassPanel>

      {selected ? (
        <ApprovalDetail
          key={`${selected.id}:${selected.status}`}
          approval={selected}
          user={user}
          supervisor={supervisor}
          onRevise={() => onRevise(selected)}
        />
      ) : (
        <GlassPanel className="">
          <EmptyState
            icon={ShieldCheck}
            title="No approval requests yet"
            description="When someone raises a scope, architecture, cost, production-risk, or new-feature request, it will show up here with the reasoning attached."
            action={
              canCreateRequest ? (
                <Button variant="primary" size="sm" onClick={onNew}>
                  <Plus aria-hidden="true" />
                  New approval request
                </Button>
              ) : undefined
            }
          />
        </GlassPanel>
      )}
    </div>
  );
}

function ApprovalDetail({
  approval,
  user,
  supervisor,
  onRevise,
}: {
  approval: Approval;
  user: User;
  supervisor?: User;
  onRevise: () => void;
}) {
  const state = useAppStore();
  const requester = getUser(state, approval.requesterId);
  const relatedTask = getTask(state, approval.relatedTaskId ?? "");
  const isOwnRequest = approval.requesterId === user.id;
  const canDecide =
    can(user.role, "decide_approvals") &&
    !isOwnRequest &&
    approval.status === "pending";
  const [comment, setComment] = useState("");
  const [error, setError] = useState("");
  const history = [...approval.history].sort((a, b) => a.at.localeCompare(b.at));

  const decide = async (decision: "approved" | "rejected" | "changes_requested") => {
    if (decision !== "approved" && !comment.trim()) {
      setError(
        decision === "rejected"
          ? "Give a clear reason so the decision is useful, not just final."
          : "Say what needs to change so the developer knows what to revise.",
      );
      return;
    }
    const result = await state.decideApproval(approval.id, decision, comment);
    if (!result.ok) {
      setError(result.message ?? "Could not record the decision.");
      return;
    }
    toast.success(result.message ?? "Decision recorded.");
    setComment("");
    setError("");
  };

  const pendingForRequester = isOwnRequest && approval.status === "pending";
  const canRevise =
    isOwnRequest &&
    can(user.role, "create_approval_requests") &&
    ["changes_requested", "rejected"].includes(approval.status);

  return (
    <GlassPanel as="section" className="p-5 sm:p-6" aria-label={`Approval request: ${approval.title}`}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <TonePill tone={KIND_TONE[approval.kind]}>
              {APPROVAL_KIND_LABELS[approval.kind]}
            </TonePill>
            <ApprovalStatusPill status={approval.status} />
          </div>
          <h2 className="serif-accent mt-3 max-w-2xl text-[29px] leading-[1.08] text-ink">
            {approval.title}
          </h2>
          <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
            {requester ? (
              <>
                <Avatar name={requester.name} tone={requester.avatarTone} size="xs" />
                <span className="font-medium text-ink">{requester.name}</span>
              </>
            ) : null}
            <span className="text-faint">·</span>
            <span>submitted {fmtDateTime(approval.submittedAt, "d MMM · HH:mm")}</span>
            <span className="text-faint">·</span>
            <span className="font-mono text-[10px]">{relativeTime(approval.submittedAt, state.demoNow)}</span>
          </div>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-faint">
            Estimated effort
          </span>
          <span className="text-sm font-medium text-ink">{approval.effort}</span>
        </div>
      </div>

      <div className="mt-5 rounded-2xl border border-line bg-tint/[0.03] p-4">
        <p className="eyebrow">The proposal</p>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{approval.description}</p>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-tint/[0.03] p-4">
          <p className="eyebrow text-mint">Why this, why now</p>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">{approval.reason}</p>
        </div>
        <div className="rounded-2xl border border-line bg-tint/[0.03] p-4">
          <p className="eyebrow text-amber">Expected impact &amp; trade-off</p>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">{approval.impact}</p>
        </div>
      </div>

      {relatedTask ? (
        <Link
          href={`/board?task=${relatedTask.id}`}
          className="group mt-3 flex items-center gap-3 rounded-2xl border border-line bg-tint/[0.03] px-4 py-3 transition-colors hover:border-line-strong hover:bg-tint/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
        >
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-line bg-tint/[0.045] text-muted">
            <CornerDownRight className="size-3.5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-mono text-[9.5px] uppercase tracking-[0.1em] text-faint">
              Related task · {relatedTask.key} · {TASK_STATUS_META[relatedTask.status].label}
            </span>
            <span className="mt-0.5 block truncate text-[13px] font-medium text-ink">
              {relatedTask.title}
            </span>
          </span>
          <ArrowUpRight className="size-4 shrink-0 text-faint transition-colors group-hover:text-mint" aria-hidden="true" />
        </Link>
      ) : null}

      {/* Decision history */}
      <div className="mt-5 border-t border-line pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow flex items-center gap-2">
            <History className="size-3.5 text-muted" aria-hidden="true" />
            Decision record
          </p>
          <span className="font-mono text-[10px] text-faint">
            {history.length} event{history.length === 1 ? "" : "s"}
          </span>
        </div>
        <ol className="mt-3 space-y-3.5 border-l border-line pl-4">
          {history.map((event) => {
            const actor = getUser(state, event.actorId);
            return (
              <li key={event.id} className="relative">
                <span
                  className={cn(
                    "absolute -left-[22px] top-1.5 size-2 rounded-full ring-4 ring-surface",
                    event.action === "approved"
                      ? "bg-mint"
                      : event.action === "rejected"
                        ? "bg-coral"
                        : event.action === "changes_requested"
                          ? "bg-amber"
                          : "bg-faint",
                  )}
                  aria-hidden="true"
                />
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="text-xs font-medium text-ink">
                    {actor?.name ?? "Someone"}{" "}
                    <span className="font-normal text-muted">
                      {APPROVAL_ACTION_LABELS[event.action].toLowerCase()}
                    </span>
                  </span>
                  <span className="font-mono text-[10px] text-faint">
                    {relativeTime(event.at, state.demoNow)} · {fmtDateTime(event.at, "d MMM · HH:mm")}
                  </span>
                </div>
                {event.note ? (
                  <blockquote className="mt-2 rounded-xl border border-line bg-tint/[0.035] px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                    “{event.note}”
                  </blockquote>
                ) : null}
              </li>
            );
          })}
        </ol>
      </div>

      {canDecide ? (
        <div className="mt-5 rounded-2xl border border-mint/20 bg-mint/[0.035] p-4">
          <p className="eyebrow text-mint">Your decision</p>
          <h3 className="mt-1.5 text-sm font-medium text-ink">
            Is this worth changing the plan for?
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Approve with context, reject with a reason, or ask for a narrower proposal. Whatever
            you choose is recorded with your note.
          </p>
          <label htmlFor="approval-decision-comment" className="sr-only">
            Decision note
          </label>
          <Textarea
            id="approval-decision-comment"
            value={comment}
            onChange={(event) => {
              setComment(event.target.value);
              if (error) setError("");
            }}
            placeholder="Why this decision? A note is required when rejecting or requesting changes."
            className="mt-3 min-h-24 border-mint/15 bg-canvas/50"
          />
          {error ? (
            <p role="alert" className="mt-2 text-xs leading-relaxed text-coral">
              {error}
            </p>
          ) : null}
          <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-relaxed text-faint">
              A rejection or change request is not a dead end. The developer can revise and
              resubmit.
            </p>
            <div className="flex shrink-0 flex-wrap justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="border-amber/30 bg-amber/[0.06] text-amber hover:border-amber/50 hover:bg-amber/[0.1]"
                onClick={() => decide("changes_requested")}
              >
                Request changes
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => decide("rejected")}
              >
                Reject
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => decide("approved")}
              >
                <CheckCircle2 aria-hidden="true" />
                Approve
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {pendingForRequester ? (
        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-line bg-tint/[0.035] p-4">
          <Clock className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
          <p className="text-xs leading-relaxed text-muted">
            <span className="font-medium text-ink">
              With {supervisor?.name.split(" ")[0] ?? "another approver"} for a decision.
            </span>{" "}
            You cannot decide your own request. You do not need to pause other work while this
            is reviewed.
          </p>
        </div>
      ) : null}

      {canRevise ? (
        <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-amber/25 bg-amber/[0.055] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <MessageSquare className="mt-0.5 size-4 shrink-0 text-amber" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-muted">
              <span className="font-medium text-ink">
                {approval.status === "changes_requested" ? "Feedback is attached." : "The request was declined."}
              </span>{" "}
              {approval.status === "changes_requested"
                ? "Revise the proposal below and send a fresh version. The original request stays on record."
                : "If circumstances change, you can send a revised request — the original stays on record."}
            </p>
          </div>
          <Button variant="secondary" size="sm" className="shrink-0" onClick={onRevise}>
            <Send aria-hidden="true" />
            {approval.status === "changes_requested" ? "Revise request" : "Submit a new version"}
          </Button>
        </div>
      ) : null}

    </GlassPanel>
  );
}

// ---------------------------------------------------------------------------
// History
// ---------------------------------------------------------------------------

function HistoryTab({ role }: { role: Role }) {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const events = getApprovalHistory(state, role, user.id);

  if (events.length === 0) {
    return (
      <GlassPanel className="mt-4">
        <EmptyState
          icon={History}
          title="No decisions on record yet"
          description="When a plan is reviewed or an approval request is decided, the decision and its reasoning will appear here."
        />
      </GlassPanel>
    );
  }

  return (
    <GlassPanel as="section" className="mt-4 overflow-hidden" aria-label="Decision history">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div>
          <p className="eyebrow text-mint">Audit trail</p>
          <h2 className="mt-1.5 text-sm font-medium text-ink">
            A clear record of who decided what, and why.
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
            Plan reviews and approval decisions stay visible. Transparency is how trust compounds.
          </p>
        </div>
        <span className="font-mono text-[10px] text-faint">
          {events.length} decision{events.length === 1 ? "" : "s"}
        </span>
      </div>

      <ol className="divide-y divide-line">
        {events.map((event) => {
          const actor = getUser(state, event.actorId);
          const requester = getUser(state, event.requesterId);
          const verb =
            event.status === "approved"
              ? "approved"
              : event.status === "rejected"
                ? "rejected"
                : event.status === "changes_requested"
                  ? "requested changes on"
                  : "updated";
          const who = actor?.name.split(" ")[0] ?? "Someone";
          const owner = requester?.name.split(" ")[0] ?? "the developer";
          const sentence =
            event.type === "plan"
              ? `${who} ${verb} ${owner}'s ${event.subject.toLowerCase()}`
              : `${who} ${verb} ${owner}'s request “${event.subject}”`;
          return (
            <li key={event.id} className="px-5 py-4 sm:px-6">
              <div className="flex items-start gap-3.5">
                <div className="hidden w-11 shrink-0 flex-col items-center rounded-xl border border-line bg-tint/[0.03] py-2 sm:flex">
                  <span className="serif-accent text-[20px] leading-none text-ink">
                    {fmtDate(event.at, "d")}
                  </span>
                  <span className="mt-0.5 font-mono text-[8.5px] uppercase leading-none tracking-[0.08em] text-faint">
                    {fmtDate(event.at, "MMM")}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {event.type === "plan" ? (
                      <PlanStatusPill
                        status={event.status as PlanStatus}
                        className="text-[9px]"
                      />
                    ) : (
                      <ApprovalStatusPill
                        status={event.status as Approval["status"]}
                        className="text-[9px]"
                      />
                    )}
                    <span className="font-mono text-[10px] text-faint">
                      {event.type === "plan" ? "Weekly plan" : "Approval request"} ·{" "}
                      {fmtDateTime(event.at, "d MMM yyyy · HH:mm")}
                    </span>
                  </div>
                  <p className="mt-2 text-[13.5px] font-medium leading-snug text-ink">
                    {sentence}
                  </p>
                  {event.note ? (
                    <blockquote className="mt-2 rounded-xl border border-line bg-tint/[0.035] px-3.5 py-2.5 text-[13px] leading-relaxed text-muted">
                      “{event.note}”
                    </blockquote>
                  ) : null}
                  <Link
                    href={event.href}
                    className="mt-2 inline-flex items-center gap-1 rounded-md text-[11px] font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                  >
                    Open the record
                    <ArrowUpRight className="size-3" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
    </GlassPanel>
  );
}
