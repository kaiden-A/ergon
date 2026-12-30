"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import {
  ArrowRight,
  ChevronRight,
  Lightbulb,
  ListTodo,
  Plus,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { TaskDetailSheet } from "@/components/tasks/TaskDetailSheet";
import { NewTaskDialog } from "@/components/tasks/NewTaskDialog";
import { Avatar } from "@/components/ui/avatar";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Progress } from "@/components/ui/progress";
import {
  getActiveSprint,
  getCurrentUser,
  getOpenBlockers,
  getResponsibilitiesForUser,
  getTask,
  getTaskStatsForResponsibility,
  getTasksForUser,
  getUser,
} from "@/lib/domain";
import {
  TASK_STATUSES,
  TASK_STATUS_META,
  fmtDate,
  relativeTime,
} from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

export function WorkspaceView() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpen] = useState(false);

  const responsibilities = useMemo(
    () => getResponsibilitiesForUser(state, user.id, sprint?.id),
    [state, user.id, sprint],
  );
  const tasks = useMemo(
    () => (sprint ? getTasksForUser(state, user.id, sprint.id) : []),
    [state, user.id, sprint],
  );
  const openBlockers = useMemo(
    () =>
      sprint
        ? getOpenBlockers(state, sprint.id).filter(
            (blocker) => getTask(state, blocker.taskId)?.assigneeId === user.id,
          )
        : [],
    [state, user.id, sprint],
  );
  const teamBlockers = useMemo(
    () => (sprint ? getOpenBlockers(state, sprint.id) : []),
    [state, sprint],
  );
  const taskIds = useMemo(() => new Set(tasks.map((task) => task.id)), [tasks]);
  const recentUpdates = useMemo(
    () =>
      state.taskUpdates
        .filter((update) => taskIds.has(update.taskId))
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 6),
    [state.taskUpdates, taskIds],
  );

  if (!sprint) {
    return (
      <>
        <PageHeader
          eyebrow="My tasks"
          title="Own the work."
          description="Responsibilities say what you're accountable for. Tasks are the work in motion."
        />
        <GlassPanel className="">
          <EmptyState
            icon={ListTodo}
            title="No active sprint yet"
            description="When your lead developer creates the next sprint and assigns responsibilities, your workspace will fill in here."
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

  const groups: { key: string; title: string; hint: string; items: Task[] }[] = [
    {
      key: "focus",
      title: "In motion",
      hint: "What you're actively moving or waiting to hear back on.",
      items: tasks
        .filter((task) => ["in_progress", "in_review"].includes(task.status))
        .sort((a, b) => TASK_STATUS_META[b.status].weight - TASK_STATUS_META[a.status].weight),
    },
    {
      key: "next",
      title: "Next up",
      hint: "Ready when you are. Pull from here when focus frees up.",
      items: tasks
        .filter((task) => ["todo", "backlog"].includes(task.status))
        .sort(
          (a, b) =>
            TASK_STATUS_META[b.status].weight - TASK_STATUS_META[a.status].weight ||
            a.dueDate?.localeCompare(b.dueDate ?? "9999") ||
            0,
        ),
    },
    {
      key: "done",
      title: "Delivered",
      hint: "Outcomes already shipped this sprint.",
      items: tasks
        .filter((task) => task.status === "done")
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow={fmtDate(state.demoNow, "EEEE d MMMM")}
        title="My tasks"
        description="What you own, what you're doing, and what's in the way."
        actions={
          <>
            <Link href="/board" className={buttonVariants({ variant: "ghost" })}>
              Board
            </Link>
            <Button variant="primary" onClick={() => setNewTaskOpen(true)}>
              <Plus aria-hidden="true" />
              New task
            </Button>
          </>
        }
      />

      <section aria-labelledby="responsibilities-title">
        <div>
          <h2 id="responsibilities-title" className="text-sm font-medium text-ink">
            Responsibilities
          </h2>
          <p className="mt-1 text-xs text-muted">What you own this sprint.</p>
        </div>

        {responsibilities.length === 0 ? (
          <GlassPanel className="mt-3">
            <EmptyState
              icon={Lightbulb}
              title="No responsibilities yet"
              description="Once your lead assigns your domain for this sprint, it will show up here."
            />
          </GlassPanel>
        ) : (
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {responsibilities.map((responsibility) => {
              const stats = getTaskStatsForResponsibility(state, responsibility.id);
              return (
                <GlassPanel as="article" key={responsibility.id} className="p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-sm font-medium leading-snug text-ink">
                        {responsibility.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-faint">
                        {responsibility.origin === "self_initiated" ? "Self-initiated" : "Assigned"}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-faint">
                      {stats.done}/{stats.total} tasks
                    </span>
                  </div>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-muted">
                    {responsibility.summary}
                  </p>
                  {responsibility.expectations ? (
                    <p className="mt-2 text-xs leading-relaxed text-faint">
                      {responsibility.expectations}
                    </p>
                  ) : null}
                  <div className="mt-4 flex items-center gap-3">
                    <Progress
                      value={stats.progress}
                      tone={responsibility.origin === "self_initiated" ? "violet" : responsibility.color}
                      size="sm"
                      label={`${responsibility.title} progress`}
                      className="flex-1"
                    />
                    <span className="w-8 text-right text-[11px] tabular-nums text-faint">
                      {stats.progress}%
                    </span>
                  </div>
                </GlassPanel>
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-4 xl:grid-cols-12">
        <GlassPanel as="section" className="p-4 sm:p-5 xl:col-span-8" aria-labelledby="tasks-title">
          <div className="flex items-center justify-between gap-3">
            <h2 id="tasks-title" className="text-sm font-medium text-ink">
              Tasks
            </h2>
            <span className="text-xs text-faint">
              {tasks.filter((task) => task.status !== "done").length} active
            </span>
          </div>

          <div className="mt-4 space-y-5">
            {groups.map((group) => (
              <div key={group.key}>
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      group.key === "focus"
                        ? "bg-info"
                        : group.key === "next"
                          ? "bg-muted"
                          : "bg-mint",
                    )}
                    aria-hidden="true"
                  />
                  <h3 className="text-xs font-medium text-ink">{group.title}</h3>
                  <span className="text-xs text-faint">{group.items.length}</span>
                </div>

                {group.items.length === 0 ? (
                  <p className="mt-2 text-xs text-faint">Nothing here.</p>
                ) : (
                  <ul className="mt-1">
                    {group.items.map((task) => {
                      const blocked = openBlockers.some(
                        (blocker) => blocker.taskId === task.id,
                      );
                      return (
                        <li key={task.id} className="border-t border-line first:border-t-0">
                          <div className="group flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedTaskId(task.id)}
                              className="flex min-w-0 flex-1 items-start gap-3 py-3 text-left focus-visible:outline-none"
                            >
                              <span
                                className={cn(
                                  "mt-1.5 size-1.5 shrink-0 rounded-full",
                                  TASK_STATUS_META[task.status].dot,
                                )}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block text-[13px] font-medium leading-snug text-ink">
                                  {task.title}
                                </span>
                                <span className="mt-1 block text-[11.5px] leading-snug text-faint">
                                  {TASK_STATUS_META[task.status].label}
                                  {task.dueDate
                                    ? ` · Due ${fmtDate(task.dueDate, "EEE d MMM")}`
                                    : ""}
                                  {blocked ? " · Blocked" : ""}
                                  {task.selfInitiated && task.status !== "done"
                                    ? " · Self-started"
                                    : ""}
                                </span>
                              </span>
                            </button>
                            <TaskStatusMenu task={task} onMoved={() => undefined} />
                            <button
                              type="button"
                              onClick={() => setSelectedTaskId(task.id)}
                              className="hidden rounded-lg p-2 text-faint transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 sm:inline-flex"
                              aria-label={`Open ${task.key}`}
                            >
                              <ChevronRight className="size-4" aria-hidden="true" />
                            </button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </GlassPanel>

        <div className="space-y-4 xl:col-span-4">
          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="your-blockers-title">
            <h2 id="your-blockers-title" className="text-sm font-medium text-ink">
              Your blockers
            </h2>
            {openBlockers.length === 0 ? (
              <p className="mt-2 text-xs leading-relaxed text-muted">
                Nothing blocked. Report one from any task if something stalls.
              </p>
            ) : (
              <ul className="mt-1">
                {openBlockers.map((blocker) => {
                  const task = getTask(state, blocker.taskId);
                  return (
                    <li key={blocker.id} className="border-t border-line first:border-t-0">
                      <button
                        type="button"
                        onClick={() => setSelectedTaskId(blocker.taskId)}
                        className="block w-full py-3 text-left focus-visible:outline-none"
                      >
                        <p className="text-[13px] font-medium leading-snug text-ink">
                          {task?.key} · {blocker.description}
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-muted">
                          Needed: {blocker.requiredAssistance}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </GlassPanel>

          {teamBlockers.length > 0 ? (
            <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="team-blockers-title">
              <h2 id="team-blockers-title" className="text-sm font-medium text-ink">
                Team blockers
              </h2>
              <ul className="mt-1">
                {teamBlockers.map((blocker) => {
                  const task = getTask(state, blocker.taskId);
                  const reporter = getUser(state, blocker.reportedBy);
                  return (
                    <li key={blocker.id} className="border-t border-line first:border-t-0">
                      <Link
                        href={`/board?task=${blocker.taskId}`}
                        className="group flex items-center gap-3 py-3 focus-visible:outline-none"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[13px] font-medium text-ink">
                            {task ? `${task.key} · ${task.title}` : blocker.description}
                          </span>
                          <span className="mt-0.5 block truncate text-xs text-faint">
                            {reporter?.name.split(" ")[0]} · {blocker.requiredAssistance}
                          </span>
                        </span>
                        <ChevronRight
                          className="size-3.5 shrink-0 text-faint transition-colors group-hover:text-mint"
                          aria-hidden="true"
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </GlassPanel>
          ) : null}

          <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="recent-updates-title">
            <h2 id="recent-updates-title" className="text-sm font-medium text-ink">
              Recent updates
            </h2>
            {recentUpdates.length === 0 ? (
              <p className="mt-2 text-xs text-muted">No updates yet.</p>
            ) : (
              <ol className="mt-1">
                {recentUpdates.map((update) => {
                  const task = getTask(state, update.taskId);
                  const author = getUser(state, update.userId);
                  return (
                    <li
                      key={update.id}
                      className="flex items-start gap-2.5 border-t border-line py-3 first:border-t-0"
                    >
                      <Avatar
                        name={author?.name ?? "Teammate"}
                        tone={author?.avatarTone}
                        size="xs"
                        className="mt-0.5"
                      />
                      <div className="min-w-0">
                        <p className="text-xs leading-snug text-muted">
                          <span className="font-medium text-ink">
                            {author?.name.split(" ")[0] ?? "Someone"}
                          </span>{" "}
                          on <span className="text-faint">{task?.key ?? "a task"}</span>
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-muted">
                          {update.message}
                        </p>
                        <p className="mt-0.5 text-[11px] text-faint">
                          {relativeTime(update.at, state.demoNow)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </GlassPanel>
        </div>
      </div>

      <TaskDetailSheet
        taskId={selectedTaskId}
        onOpenChange={(open) => {
          if (!open) setSelectedTaskId(null);
        }}
      />
      <NewTaskDialog
        open={newTaskOpen}
        onOpenChange={setNewTaskOpen}
        defaultStatus="todo"
        onCreated={(taskId) => setSelectedTaskId(taskId)}
      />
    </>
  );
}

function TaskStatusMenu({
  task,
  onMoved,
}: {
  task: Task;
  onMoved: () => void;
}) {
  const state = useAppStore();
  const moveTo = async (status: TaskStatus) => {
    if (status === task.status) return;
    const result = await state.moveTask(task.id, status);
    if (!result.ok) {
      toast.error(result.message ?? "Could not move the task.");
      return;
    }
    if (result.message) toast.success(result.message);
    else if (status === "done") toast.success(`${task.key} moved to Done.`);
    onMoved();
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Change status for ${task.key}`}
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-faint transition-colors hover:bg-tint/[0.07] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true" fill="currentColor">
            <circle cx="3" cy="8" r="1.3" />
            <circle cx="8" cy="8" r="1.3" />
            <circle cx="13" cy="8" r="1.3" />
          </svg>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[11.5rem]">
        <DropdownMenuLabel>Move {task.key} to</DropdownMenuLabel>
        {TASK_STATUSES.map((status) => (
          <DropdownMenuItem
            key={status}
            disabled={status === task.status}
            onSelect={() => moveTo(status)}
          >
            <span className={cn("size-1.5 rounded-full", TASK_STATUS_META[status].dot)} aria-hidden="true" />
            <span className="flex-1">{TASK_STATUS_META[status].label}</span>
            {status === task.status ? (
              <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
                Now
              </span>
            ) : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled className="text-[11px] text-faint">
          <ArrowRight className="size-3.5" aria-hidden="true" />
          Open the task for full details
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
