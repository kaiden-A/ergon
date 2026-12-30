"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CornerDownRight,
  Link2,
  Lock,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  ShieldAlert,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { NewApprovalDialog } from "@/components/approvals/NewApprovalDialog";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  SheetContent,
} from "@/components/ui/dialog";
import { Field, Input, Select, Textarea, inputClass } from "@/components/ui/input";
import { SelfStartedBadge } from "@/components/common/Meta";
import {
  canMoveTask,
  getCurrentUser,
  getOpenBlockersForTask,
  getSprintWeeks,
  getTeamUsers,
  getUser,
  getUserName,
} from "@/lib/domain";
import {
  PRIORITY_META,
  TASK_STATUSES,
  TASK_STATUS_META,
  fmtDate,
  relativeTime,
  TONE_CHIP,
} from "@/lib/format";
import { can, isDeveloperRole } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

export function TaskDetailSheet({
  taskId,
  onOpenChange,
}: {
  taskId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const state = useAppStore();
  const task = taskId ? state.tasks.find((item) => item.id === taskId) : undefined;
  return (
    <Dialog open={Boolean(task)} onOpenChange={onOpenChange}>
      <SheetContent
        className="max-w-xl overflow-y-auto p-0"
        aria-describedby="task-sheet-description"
      >
        {task ? (
          <TaskDetailBody key={task.id} task={task} onClose={() => onOpenChange(false)} />
        ) : null}
      </SheetContent>
    </Dialog>
  );
}

function TaskDetailBody({
  task,
  onClose,
}: {
  task: Task;
  onClose: () => void;
}) {
  const state = useAppStore();
  const actor = getCurrentUser(state);
  const sprint = state.sprints.find((item) => item.id === task.sprintId);
  const canEdit =
    Boolean(sprint && sprint.status === "active") && can(actor.role, "edit_tasks");
  const readOnlyReason =
    sprint && sprint.status !== "active"
      ? "This sprint is completed. The task is read-only."
      : !can(actor.role, "edit_tasks")
        ? "Your role has view-only access to sprint tasks."
        : null;

  const canMove = canEdit && canMoveTask(task, actor);
  const openBlocker = getOpenBlockersForTask(state, task.id)[0];
  const resolvedBlockers = state.blockers.filter(
    (blocker) => blocker.taskId === task.id && blocker.status === "resolved",
  );
  const updates = state.taskUpdates
    .filter((update) => update.taskId === task.id)
    .sort((a, b) => b.at.localeCompare(a.at));
  const responsibility = state.responsibilities.find(
    (item) => item.id === task.responsibilityId,
  );
  const objective = sprint?.objectives.find((item) => item.id === task.objectiveId);
  const commitment = state.commitments.find((item) => item.id === task.commitmentId);
  const commitmentPlan = commitment
    ? state.plans.find((plan) => plan.id === commitment.planId)
    : undefined;
  const assignee = getUser(state, task.assigneeId);
  const sprintResponsibilities = sprint
    ? state.responsibilities.filter((item) => item.sprintId === sprint.id)
    : [];
  const blockerCandidates = getTeamUsers(state).filter((user) => user.id !== actor.id);
  const defaultRelevantPerson =
    blockerCandidates.find((user) => user.role === "lead")?.id ??
    blockerCandidates.find((user) => user.role === "supervisor")?.id ??
    "";

  // Main details
  const [editing, setEditing] = useState(false);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [priority, setPriority] = useState<Priority>(task.priority);
  const [assigneeId, setAssigneeId] = useState(task.assigneeId ?? "");
  const [responsibilityId, setResponsibilityId] = useState(task.responsibilityId ?? "");
  const [objectiveId, setObjectiveId] = useState(task.objectiveId ?? "");
  const [dueDate, setDueDate] = useState(task.dueDate ?? "");
  const [titleError, setTitleError] = useState("");

  // Subtasks / links / comments
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [comment, setComment] = useState("");

  // Blocker forms
  const [showBlockerForm, setShowBlockerForm] = useState(false);
  const [blockerDescription, setBlockerDescription] = useState("");
  const [blockerReason, setBlockerReason] = useState("");
  const [blockerAssistance, setBlockerAssistance] = useState("");
  const [blockerPerson, setBlockerPerson] = useState(defaultRelevantPerson);
  const [blockerTeam, setBlockerTeam] = useState("Platform");
  const [blockerError, setBlockerError] = useState("");
  const [resolving, setResolving] = useState(false);
  const [resolutionNote, setResolutionNote] = useState("");

  const beginEditing = () => {
    setTitle(task.title);
    setDescription(task.description);
    setPriority(task.priority);
    setAssigneeId(task.assigneeId ?? "");
    setResponsibilityId(task.responsibilityId ?? "");
    setObjectiveId(task.objectiveId ?? "");
    setDueDate(task.dueDate ?? "");
    setTitleError("");
    setEditing(true);
  };

  const handleMove = async (next: TaskStatus) => {
    if (next === task.status) return;
    const result = await state.moveTask(task.id, next);
    if (!result.ok) {
      toast.error(result.message ?? "Could not move the task.");
      return;
    }
    if (result.message) {
      toast.success(result.message);
    } else if (next === "done") {
      toast.success(`${task.key} moved to Done.`);
    }
  };

  const saveDetails = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setTitleError("A task needs a title.");
      return;
    }
    const result = await state.updateTask(task.id, {
      title,
      description,
      priority,
      assigneeId: assigneeId || undefined,
      responsibilityId: responsibilityId || undefined,
      objectiveId: objectiveId || undefined,
      dueDate: dueDate || undefined,
    });
    if (!result.ok) {
      toast.error(result.message ?? "Could not save the task.");
      return;
    }
    toast.success("Task details saved.");
    setEditing(false);
  };

  const addSubtask = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!subtaskTitle.trim()) return;
    const result = await state.addSubtask(task.id, subtaskTitle);
    if (!result.ok) {
      toast.error(result.message ?? "Could not add the subtask.");
      return;
    }
    setSubtaskTitle("");
  };

  const toggleSubtask = async (subtaskId: string) => {
    const result = await state.toggleSubtask(task.id, subtaskId);
    if (!result.ok) toast.error(result.message ?? "Could not update the subtask.");
  };

  const addLink = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!linkUrl.trim()) {
      toast.error("Paste a link first.");
      return;
    }
    const result = await state.addTaskLink(task.id, linkLabel, linkUrl);
    if (!result.ok) {
      toast.error(result.message ?? "Could not attach the link.");
      return;
    }
    setLinkLabel("");
    setLinkUrl("");
    toast.success("Link attached.");
  };

  const removeLink = async (linkId: string) => {
    const result = await state.removeTaskLink(task.id, linkId);
    if (!result.ok) toast.error(result.message ?? "Could not remove the link.");
  };

  const submitComment = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!comment.trim()) return;
    const result = await state.addTaskComment(task.id, comment);
    if (!result.ok) {
      toast.error(result.message ?? "Could not add the update.");
      return;
    }
    setComment("");
  };

  const submitBlocker = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!blockerDescription.trim() || !blockerReason.trim() || !blockerAssistance.trim()) {
      setBlockerError("Describe what is stuck, why, and what would unblock it.");
      return;
    }
    const result = await state.reportBlocker({
      taskId: task.id,
      description: blockerDescription,
      reason: blockerReason,
      requiredAssistance: blockerAssistance,
      relevantPersonId: blockerPerson || undefined,
      relevantTeam: blockerTeam,
    });
    if (!result.ok) {
      setBlockerError(result.message ?? "Could not report the blocker.");
      return;
    }
    toast.success(result.message ?? "Blocker shared.");
    setShowBlockerForm(false);
    setBlockerDescription("");
    setBlockerReason("");
    setBlockerAssistance("");
    setBlockerError("");
  };

  const resolveBlocker = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!openBlocker) return;
    const result = await state.resolveBlocker(openBlocker.id, resolutionNote);
    if (!result.ok) {
      toast.error(result.message ?? "Could not resolve the blocker.");
      return;
    }
    toast.success(result.message ?? "Blocker resolved.");
    setResolving(false);
    setResolutionNote("");
  };

  const doneSubtasks = task.subtasks.filter((item) => item.done).length;

  return (
    <>
    <div>
      <div className="border-b border-line px-5 pb-5 pt-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 pr-10">
          <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-mint">
            {task.key}
          </span>
          <span className="text-faint" aria-hidden="true">
            /
          </span>
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
            {sprint?.code ?? "Sprint"} · {sprint?.name.split("—")[0].trim() ?? "Sprint"}
          </span>
          {task.selfInitiated ? <SelfStartedBadge /> : null}
        </div>
        <DialogTitle className="sr-only">{task.title}</DialogTitle>
        <DialogDescription id="task-sheet-description" className="sr-only">
          Task details, ownership thread, subtasks, links, blockers, and updates.
        </DialogDescription>

        {readOnlyReason ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-tint/[0.035] px-3 py-2.5 text-xs leading-relaxed text-muted">
            <Lock className="mt-0.5 size-3.5 shrink-0 text-faint" aria-hidden="true" />
            {readOnlyReason}
          </div>
        ) : null}

        {editing ? (
          <form onSubmit={saveDetails} className="mt-4 space-y-4">
            <Field label="Title" htmlFor="task-edit-title" error={titleError || undefined}>
              <Input
                id="task-edit-title"
                value={title}
                onChange={(event) => {
                  setTitle(event.target.value);
                  if (titleError) setTitleError("");
                }}
                autoFocus
              />
            </Field>
            <Field label="Description" htmlFor="task-edit-description" optional>
              <Textarea
                id="task-edit-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What does good look like? Add constraints or context."
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Priority" htmlFor="task-edit-priority">
                <Select
                  id="task-edit-priority"
                  value={priority}
                  onChange={(event) => setPriority(event.target.value as Priority)}
                >
                  {Object.entries(PRIORITY_META).map(([value, meta]) => (
                    <option key={value} value={value}>
                      {meta.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Assignee" htmlFor="task-edit-assignee">
                <Select
                  id="task-edit-assignee"
                  value={assigneeId}
                  onChange={(event) => setAssigneeId(event.target.value)}
                >
                  <option value="">Unassigned</option>
                  {getTeamUsers(state)
                    .filter((user) => isDeveloperRole(user.role))
                    .map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Due date" htmlFor="task-edit-due" optional>
                <Input
                  id="task-edit-due"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </Field>
              <Field label="Responsibility" htmlFor="task-edit-responsibility" optional>
                <Select
                  id="task-edit-responsibility"
                  value={responsibilityId}
                  onChange={(event) => setResponsibilityId(event.target.value)}
                >
                  <option value="">Not linked</option>
                  {sprintResponsibilities.map((item) => (
                    <option key={item.id} value={item.id}>
                      {getUserName(state, item.userId)} · {item.title}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Sprint objective" htmlFor="task-edit-objective" optional className="sm:col-span-2">
                <Select
                  id="task-edit-objective"
                  value={objectiveId}
                  onChange={(event) => setObjectiveId(event.target.value)}
                >
                  <option value="">Not linked</option>
                  {sprint?.objectives.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEditing(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm">
                <Check aria-hidden="true" />
                Save details
              </Button>
            </div>
          </form>
        ) : (
          <>
            <h2 className="serif-accent mt-3 text-[30px] leading-[1.08] text-ink">
              {task.title}
            </h2>
            <p
              className={cn(
                "mt-3 whitespace-pre-wrap text-[13px] leading-relaxed",
                task.description ? "text-muted" : "text-faint",
              )}
            >
              {task.description || "No description yet. Add context when you're ready."}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              {assignee ? (
                <span className="inline-flex items-center gap-2">
                  <Avatar name={assignee.name} tone={assignee.avatarTone} size="xs" />
                  {assignee.name}
                </span>
              ) : (
                <span className="text-faint">Unassigned</span>
              )}
              <span
                className={cn(
                  "inline-flex items-center rounded-full border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.06em]",
                  PRIORITY_META[task.priority].className,
                )}
              >
                {PRIORITY_META[task.priority].label}
              </span>
              {task.dueDate ? (
                <span className="font-mono text-[10px] text-faint">
                  Due {fmtDate(task.dueDate, "EEE d MMM")}
                </span>
              ) : null}
              {canEdit ? (
                <button
                  type="button"
                  onClick={beginEditing}
                  className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                >
                  <Pencil className="size-3" aria-hidden="true" />
                  Edit details
                </button>
              ) : null}
            </div>
          </>
        )}

        <div className="mt-5 flex flex-wrap items-center gap-2.5">
          <label htmlFor="task-status-select" className="eyebrow">
            Column
          </label>
          {canMove ? (
            <span className="relative inline-block">
              <select
                id="task-status-select"
                value={task.status}
                onChange={(event) => handleMove(event.target.value as TaskStatus)}
                className={cn(
                  inputClass,
                  "h-8 w-auto min-w-[150px] pr-8 font-mono text-[10px] uppercase tracking-[0.06em]",
                )}
              >
                {TASK_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {TASK_STATUS_META[status].label}
                  </option>
                ))}
              </select>
              <svg
                aria-hidden="true"
                viewBox="0 0 12 12"
                className="pointer-events-none absolute right-2.5 top-1/2 size-3 -translate-y-1/2 text-muted"
              >
                <path
                  d="M2.5 4.5 6 8l3.5-3.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          ) : (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 font-mono text-[10px] uppercase tracking-[0.06em]",
                TASK_STATUS_META[task.status].pill,
              )}
            >
              <span
                className={cn("size-1.5 rounded-full", TASK_STATUS_META[task.status].dot)}
                aria-hidden="true"
              />
              {TASK_STATUS_META[task.status].label}
            </span>
          )}
          {canMove && task.status !== "done" ? (
            <span className="ml-auto font-mono text-[10px] text-faint">
              Moving to Done awards XP once.
            </span>
          ) : null}
          {canEdit && !canMove ? (
            <span className="text-[11px] leading-relaxed text-faint">
              {task.assigneeId
                ? `Only ${getUserName(state, task.assigneeId)} can move this task.`
                : "Only a lead developer can move an unassigned task."}
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-6 px-5 py-5 sm:px-6">
        {/* Thread of accountability */}
        <section aria-labelledby="task-thread-title">
          <div className="flex items-center justify-between">
            <p id="task-thread-title" className="eyebrow">
              Thread
            </p>
            <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
              Responsibility → Commitment → Task
            </span>
          </div>
          <div className="mt-3 rounded-2xl border border-line bg-tint/[0.03] p-4">
            <ThreadRow
              label="Responsibility"
              title={responsibility ? responsibility.title : "No responsibility linked"}
              detail={
                responsibility
                  ? `${getUserName(state, responsibility.userId)}${responsibility.origin === "self_initiated" ? " · self-initiated" : ""}`
                  : "Connect the task to the responsibility it serves."
              }
              dotClass={
                responsibility
                  ? responsibility.color === "mint"
                    ? "bg-mint"
                    : responsibility.color === "sky"
                      ? "bg-info"
                      : responsibility.color === "violet"
                        ? "bg-violet"
                        : responsibility.color === "amber"
                          ? "bg-amber"
                          : "bg-coral"
                  : undefined
              }
            />
            <ThreadConnector />
            <ThreadRow
              label="Commitment"
              title={commitment ? commitment.title : "Not linked to a weekly commitment"}
              detail={
                commitment
                  ? `${fmtDate(commitment.scheduledDate, "EEE d MMM")} · ${commitment.expectedOutcome}`
                  : "Not every task starts as a plan. Link one from Edit details if it belongs to a weekly commitment."
              }
              dotClass={commitment ? "bg-info" : undefined}
              footnote={
                commitmentPlan
                  ? `${getSprintWeeks(sprint).find((week) => week.weekStart === commitmentPlan.weekStart)?.label ?? "Weekly"} plan`
                  : undefined
              }
            />
            <ThreadConnector />
            <ThreadRow
              label="Sprint objective"
              title={objective ? objective.title : "No objective linked"}
              detail={
                objective
                  ? objective.description
                  : sprint
                    ? `No objective on ${sprint.code} is linked yet.`
                    : undefined
              }
              dotClass={objective ? "bg-violet" : undefined}
            />
          </div>
        </section>

        {/* Subtasks */}
        <section aria-labelledby="task-subtasks-title" className="border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <p id="task-subtasks-title" className="eyebrow">
              Subtasks
            </p>
            <span className="font-mono text-[10px] text-faint">
              {task.subtasks.length > 0 ? `${doneSubtasks} of ${task.subtasks.length} done` : "None yet"}
            </span>
          </div>
          {task.subtasks.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {task.subtasks.map((subtask) => (
                <li key={subtask.id}>
                  <button
                    type="button"
                    disabled={!canEdit}
                    onClick={() => toggleSubtask(subtask.id)}
                    aria-pressed={subtask.done}
                    className="group flex w-full items-start gap-2.5 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-tint/[0.045] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 disabled:cursor-default disabled:hover:bg-transparent"
                  >
                    <span
                      className={cn(
                        "mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors",
                        subtask.done
                          ? "border-mint/60 bg-mint text-accent-contrast"
                          : "border-line-strong bg-transparent text-transparent group-hover:border-muted",
                      )}
                    >
                      <Check className="size-3" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                    <span
                      className={cn(
                        "text-[13px] leading-snug",
                        subtask.done ? "text-faint line-through decoration-faint/50" : "text-ink",
                      )}
                    >
                      {subtask.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-faint">
              Break the work into a few checkable steps when that helps you think.
            </p>
          )}
          {canEdit ? (
            <form onSubmit={addSubtask} className="mt-3 flex gap-2">
              <label htmlFor="new-subtask" className="sr-only">
                Add a subtask
              </label>
              <input
                id="new-subtask"
                value={subtaskTitle}
                onChange={(event) => setSubtaskTitle(event.target.value)}
                placeholder="Add a subtask…"
                className={cn(inputClass, "h-8 text-xs")}
              />
              <Button type="submit" size="sm" variant="subtle" disabled={!subtaskTitle.trim()}>
                <Plus aria-hidden="true" />
                Add
              </Button>
            </form>
          ) : null}
        </section>

        {/* Links */}
        <section aria-labelledby="task-links-title" className="border-t border-line pt-5">
          <p id="task-links-title" className="eyebrow">
            Links & pull requests
          </p>
          {task.links.length > 0 ? (
            <ul className="mt-3 space-y-1.5">
              {task.links.map((link) => (
                <li
                  key={link.id}
                  className="flex items-center gap-2 rounded-xl border border-line bg-tint/[0.03] px-3 py-2"
                >
                  <Link2 className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
                  <a
                    href={link.url}
                    target="_blank"
                    rel="noreferrer noopener"
                    className="min-w-0 flex-1 truncate text-xs font-medium text-ink underline decoration-line-strong underline-offset-4 transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                  >
                    {link.label}
                  </a>
                  <ArrowUpRight className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => removeLink(link.id)}
                      aria-label={`Remove link ${link.label}`}
                      className="rounded-md p-1 text-faint transition-colors hover:bg-coral/10 hover:text-coral focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-faint">
              Attach the pull request, design file, or evidence that helps someone review the work.
            </p>
          )}
          {canEdit ? (
            <form onSubmit={addLink} className="mt-3 grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]">
              <label htmlFor="link-label" className="sr-only">
                Link label
              </label>
              <input
                id="link-label"
                value={linkLabel}
                onChange={(event) => setLinkLabel(event.target.value)}
                placeholder="Label (e.g. PR #143)"
                className={cn(inputClass, "h-8 text-xs")}
              />
              <label htmlFor="link-url" className="sr-only">
                Link URL
              </label>
              <input
                id="link-url"
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                placeholder="https://github.com/…"
                className={cn(inputClass, "h-8 text-xs")}
              />
              <Button type="submit" size="sm" variant="subtle" disabled={!linkUrl.trim()}>
                <Link2 aria-hidden="true" />
                Attach
              </Button>
            </form>
          ) : null}
        </section>

        {/* Blockers */}
        <section aria-labelledby="task-blocker-title" className="border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <p id="task-blocker-title" className="eyebrow">
              Blocker
            </p>
            {resolvedBlockers.length > 0 ? (
              <span className="font-mono text-[10px] text-faint">
                {resolvedBlockers.length} resolved before
              </span>
            ) : null}
          </div>

          {openBlocker ? (
            <div className="mt-3 overflow-hidden rounded-2xl border border-coral/25 bg-coral/[0.055]">
              <div className="flex items-start gap-2.5 border-b border-coral/15 px-4 py-3">
                <AlertTriangle className="mt-0.5 size-4 shrink-0 text-coral" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[13px] font-medium leading-snug text-ink">
                    {openBlocker.description}
                  </p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.07em] text-coral">
                    Open · reported {relativeTime(openBlocker.reportedAt, state.demoNow)} by{" "}
                    {getUserName(state, openBlocker.reportedBy)}
                  </p>
                </div>
              </div>
              <dl className="space-y-2.5 px-4 py-3 text-xs leading-relaxed">
                <div>
                  <dt className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-faint">
                    Why it is stuck
                  </dt>
                  <dd className="mt-1 text-muted">{openBlocker.reason}</dd>
                </div>
                <div>
                  <dt className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-faint">
                    Needed to unblock
                  </dt>
                  <dd className="mt-1 text-ink">{openBlocker.requiredAssistance}</dd>
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-1 font-mono text-[10px] text-faint">
                  <span>
                    For: {openBlocker.relevantPersonId ? getUserName(state, openBlocker.relevantPersonId) : "Team"}
                  </span>
                  <span>Area: {openBlocker.relevantTeam}</span>
                </div>
              </dl>
              {canEdit ? (
                <div className="border-t border-coral/15 px-4 py-3">
                  {resolving ? (
                    <form onSubmit={resolveBlocker} className="space-y-2.5">
                      <label htmlFor="resolution-note" className="text-xs font-medium text-ink">
                        What changed?
                      </label>
                      <Textarea
                        id="resolution-note"
                        value={resolutionNote}
                        onChange={(event) => setResolutionNote(event.target.value)}
                        placeholder="e.g. Staging bucket provisioned and preview secrets updated."
                        className="min-h-16 border-coral/20 bg-tint/[0.04] text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <Button variant="ghost" size="sm" onClick={() => setResolving(false)}>
                          Cancel
                        </Button>
                        <Button type="submit" size="sm" variant="primary">
                          <Check aria-hidden="true" />
                          Mark resolved
                        </Button>
                      </div>
                    </form>
                  ) : (
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() => setResolving(true)}
                      className="w-full"
                    >
                      <ShieldAlert aria-hidden="true" />
                      We fixed it — mark this blocker resolved
                    </Button>
                  )}
                </div>
              ) : null}
            </div>
          ) : canEdit ? (
            showBlockerForm ? (
              <form
                onSubmit={submitBlocker}
                className="mt-3 space-y-3 rounded-2xl border border-line bg-tint/[0.03] p-4"
              >
                <Field label="What is stuck?" htmlFor="blocker-description">
                  <Textarea
                    id="blocker-description"
                    value={blockerDescription}
                    onChange={(event) => setBlockerDescription(event.target.value)}
                    placeholder="Describe the obstacle in one or two sentences."
                    className="min-h-16 text-xs"
                  />
                </Field>
                <Field label="Why is it stuck?" htmlFor="blocker-reason">
                  <Textarea
                    id="blocker-reason"
                    value={blockerReason}
                    onChange={(event) => setBlockerReason(event.target.value)}
                    placeholder="The cause, as far as you understand it."
                    className="min-h-16 text-xs"
                  />
                </Field>
                <Field label="What would unblock it?" htmlFor="blocker-assistance">
                  <Textarea
                    id="blocker-assistance"
                    value={blockerAssistance}
                    onChange={(event) => setBlockerAssistance(event.target.value)}
                    placeholder="The decision, access, or help you need."
                    className="min-h-16 text-xs"
                  />
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Who can help?" htmlFor="blocker-person">
                    <Select
                      id="blocker-person"
                      value={blockerPerson}
                      onChange={(event) => setBlockerPerson(event.target.value)}
                    >
                      <option value="">Choose automatically</option>
                      {blockerCandidates.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.name} · {user.title}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Team or area" htmlFor="blocker-team">
                    <Input
                      id="blocker-team"
                      value={blockerTeam}
                      onChange={(event) => setBlockerTeam(event.target.value)}
                      placeholder="e.g. Platform"
                    />
                  </Field>
                </div>
                {blockerError ? (
                  <p role="alert" className="text-xs text-coral">
                    {blockerError}
                  </p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => setShowBlockerForm(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" variant="primary">
                    Share blocker
                  </Button>
                </div>
              </form>
            ) : (
              <div className="mt-3 rounded-2xl border border-dashed border-line px-4 py-3.5">
                <p className="text-xs leading-relaxed text-muted">
                  Stuck? Say so early. A clear blocker gives the team something to remove —
                  it is not a mark against your work.
                </p>
                <Button
                  size="sm"
                  variant="subtle"
                  className="mt-3"
                  onClick={() => setShowBlockerForm(true)}
                >
                  <AlertTriangle aria-hidden="true" />
                  Report blocker
                </Button>
              </div>
            )
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-faint">
              No blocker reported on this task.
            </p>
          )}

          {!openBlocker && resolvedBlockers.length > 0 ? (
            <div className="mt-4 space-y-2">
              {resolvedBlockers.map((blocker) => (
                <div
                  key={blocker.id}
                  className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5 text-xs leading-relaxed"
                >
                  <p className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.06em] text-mint">
                    <Check className="size-3" aria-hidden="true" />
                    Resolved {relativeTime(blocker.resolvedAt ?? blocker.reportedAt, state.demoNow)} by{" "}
                    {getUserName(state, blocker.resolvedBy)}
                  </p>
                  <p className="mt-1 text-muted">{blocker.resolutionNote}</p>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {/* Updates and comments */}
        <section aria-labelledby="task-updates-title" className="border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <p id="task-updates-title" className="eyebrow">
              Updates
            </p>
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-faint">
              <MessageSquare className="size-3" aria-hidden="true" />
              {updates.length}
            </span>
          </div>
          {canEdit ? (
            <form onSubmit={submitComment} className="mt-3">
              <label htmlFor="task-comment" className="sr-only">
                Add an update
              </label>
              <Textarea
                id="task-comment"
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="Share a short update, decision, or question…"
                className="min-h-20 text-xs"
              />
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="text-[11px] text-faint">
                  Kept with the task, so nobody has to ask what changed.
                </span>
                <Button type="submit" size="sm" variant="primary" disabled={!comment.trim()}>
                  <Send aria-hidden="true" />
                  Add update
                </Button>
              </div>
            </form>
          ) : null}

          {updates.length > 0 ? (
            <ol className="mt-4 space-y-3.5 border-l border-line pl-4">
              {updates.map((update) => {
                const author = getUser(state, update.userId);
                return (
                  <li key={update.id} className="relative">
                    <span
                      className={cn(
                        "absolute -left-[22px] top-1.5 size-2 rounded-full ring-4 ring-surface",
                        update.kind === "comment"
                          ? "bg-info"
                          : update.kind === "blocker"
                            ? "bg-coral"
                            : update.kind === "moved"
                              ? "bg-mint"
                              : update.kind === "scope"
                                ? "bg-amber"
                                : "bg-faint",
                      )}
                      aria-hidden="true"
                    />
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <span className="text-xs font-medium text-ink">
                        {author?.name ?? "Someone"}
                      </span>
                      <span className="font-mono text-[10px] text-faint">
                        {relativeTime(update.at, state.demoNow)}
                      </span>
                    </div>
                    <p
                      className={cn(
                        "mt-1 whitespace-pre-wrap text-[12.5px] leading-relaxed",
                        update.kind === "comment" ? "text-ink" : "text-muted",
                      )}
                    >
                      {update.message}
                    </p>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className="mt-3 text-xs text-faint">No updates yet.</p>
          )}
        </section>

        {/* Footer actions */}
        <div className="flex flex-col gap-2 border-t border-line pt-5 sm:flex-row sm:items-center sm:justify-between">
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setApprovalOpen(true)}
            >
              <CornerDownRight aria-hidden="true" />
              Raise approval request
            </Button>
          ) : (
            <span />
          )}
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
    <NewApprovalDialog
      open={approvalOpen}
      onOpenChange={setApprovalOpen}
      prefillTaskId={task.id}
      onCreated={() => setApprovalOpen(false)}
    />
    </>
  );
}

function ThreadRow({
  label,
  title,
  detail,
  dotClass,
  footnote,
}: {
  label: string;
  title: string;
  detail?: string;
  dotClass?: string;
  footnote?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          "mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-line bg-tint/[0.045]",
          dotClass ? "border-transparent" : "",
        )}
        aria-hidden="true"
      >
        {dotClass ? (
          <span className={cn("size-2 rounded-full", dotClass)} />
        ) : (
          <span className="size-1 rounded-full bg-faint" />
        )}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-faint">
            {label}
          </p>
          {footnote ? (
            <span className={cn("rounded-full border px-1.5 py-0.5 font-mono text-[9px]", TONE_CHIP.mint)}>
              {footnote}
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-[13px] font-medium leading-snug text-ink">{title}</p>
        {detail ? (
          <p className="mt-1 text-xs leading-relaxed text-muted">{detail}</p>
        ) : null}
      </div>
    </div>
  );
}

function ThreadConnector() {
  return <div className="ml-[9.5px] h-3 w-px bg-line" aria-hidden="true" />;
}
