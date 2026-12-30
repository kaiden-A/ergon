"use client";

import { useCallback, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  pointerWithin,
  rectIntersection,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  CircleDot,
  GripVertical,
  Lightbulb,
  Link2,
  ListChecks,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { PriorityBadge, ResponsibilityChip } from "@/components/common/Meta";
import { ProjectSwitcher } from "@/components/projects/ProjectSwitcher";
import { NewSprintDialog } from "@/components/sprints/NewSprintDialog";
import { NewTaskDialog } from "@/components/tasks/NewTaskDialog";
import { TaskDetailSheet } from "@/components/tasks/TaskDetailSheet";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { Input, Select } from "@/components/ui/input";
import {
  canMoveTask,
  getActiveProject,
  getActiveSprint,
  getActiveTeam,
  getCurrentUser,
  getDevelopers,
  getObjectiveRows,
  getOpenBlockersForTask,
  getProjectSprints,
  getSprintDaysLeft,
  getUser,
  getUserName,
} from "@/lib/domain";
import {
  PRIORITY_META,
  TASK_STATUSES,
  TASK_STATUS_META,
  dateOnly,
  fmtDate,
  formatDateRange,
} from "@/lib/format";
import { can } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { ObjectiveRow } from "@/lib/domain";
import type { Priority, Task, TaskStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

const COLUMN_EMPTY: Record<TaskStatus, string> = {
  backlog: "Ideas and not-yet-scheduled work live here.",
  todo: "Ready to pick up. Nothing queued yet.",
  in_progress: "Nothing in motion right now.",
  in_review: "Nothing waiting for a second pair of eyes.",
  done: "Delivered work will collect here.",
};

export function BoardView() {
  const state = useAppStore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const actor = getCurrentUser(state);
  const activeTeam = getActiveTeam(state);
  const activeProject = getActiveProject(state);
  // The board shows the active project's sprints only.
  const projectSprints = useMemo(
    () => getProjectSprints(state, activeProject?.id),
    [state, activeProject?.id],
  );
  const activeSprint = getActiveSprint(state);
  const sprintsSorted = useMemo(
    () =>
      [...projectSprints].sort((a, b) => {
        if (a.status === "active") return -1;
        if (b.status === "active") return 1;
        return b.startDate.localeCompare(a.startDate);
      }),
    [projectSprints],
  );
  const sprintParam = searchParams.get("sprint");
  const selectedSprint =
    projectSprints.find((sprint) => sprint.id === sprintParam) ?? activeSprint;
  const developers = useMemo(() => getDevelopers(state), [state]);

  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [responsibilityFilter, setResponsibilityFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | Priority>("all");
  const [statusFilter, setStatusFilter] = useState<"all" | TaskStatus>("all");
  const [blockedOnly, setBlockedOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [objectivesOpen, setObjectivesOpen] = useState(false);
  const [taskDialog, setTaskDialog] = useState<{
    open: boolean;
    defaultStatus: TaskStatus;
  }>({ open: false, defaultStatus: "todo" });
  const [activeId, setActiveId] = useState<string | null>(null);

  const updateParams = useCallback(
    (updates: Record<string, string | null>) => {
      const params = new URLSearchParams(searchParams.toString());
      for (const [key, value] of Object.entries(updates)) {
        if (value === null) params.delete(key);
        else params.set(key, value);
      }
      const query = params.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, {
        scroll: false,
      });
    },
    [pathname, router, searchParams],
  );

  const selectedTaskId = searchParams.get("task");
  const sprintDialogOpen = searchParams.get("newSprint") === "1";

  const canEdit = Boolean(
    selectedSprint &&
      selectedSprint.status === "active" &&
      can(actor.role, "edit_tasks"),
  );

  const openBlockersByTask = useMemo(() => {
    const map = new Map<string, number>();
    for (const blocker of state.blockers) {
      if (blocker.status === "open") {
        map.set(blocker.taskId, (map.get(blocker.taskId) ?? 0) + 1);
      }
    }
    return map;
  }, [state.blockers]);

  const sprintTasks = useMemo(
    () =>
      selectedSprint
        ? state.tasks.filter((task) => task.sprintId === selectedSprint.id)
        : [],
    [state.tasks, selectedSprint],
  );

  const filtersActive =
    assigneeFilter !== "all" ||
    responsibilityFilter !== "all" ||
    priorityFilter !== "all" ||
    statusFilter !== "all" ||
    blockedOnly ||
    search.trim().length > 0;
  const hiddenFilterCount = [
    assigneeFilter !== "all",
    responsibilityFilter !== "all",
    priorityFilter !== "all",
    statusFilter !== "all",
    blockedOnly,
  ].filter(Boolean).length;

  const filteredTasks = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sprintTasks
      .filter((task) => {
        if (assigneeFilter === "unassigned" && task.assigneeId) return false;
        if (
          assigneeFilter !== "all" &&
          assigneeFilter !== "unassigned" &&
          task.assigneeId !== assigneeFilter
        ) {
          return false;
        }
        if (responsibilityFilter !== "all" && task.responsibilityId !== responsibilityFilter) {
          return false;
        }
        if (priorityFilter !== "all" && task.priority !== priorityFilter) return false;
        if (statusFilter !== "all" && task.status !== statusFilter) return false;
        if (blockedOnly && !openBlockersByTask.get(task.id)) return false;
        if (
          query &&
          !`${task.key} ${task.title} ${task.labels.join(" ")}`.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          PRIORITY_META[b.priority].rank - PRIORITY_META[a.priority].rank ||
          (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") ||
          a.key.localeCompare(b.key),
      );
  }, [
    sprintTasks,
    assigneeFilter,
    responsibilityFilter,
    priorityFilter,
    statusFilter,
    blockedOnly,
    search,
    openBlockersByTask,
  ]);

  const tasksByStatus = useMemo(() => {
    const map: Record<TaskStatus, Task[]> = {
      backlog: [],
      todo: [],
      in_progress: [],
      in_review: [],
      done: [],
    };
    for (const task of filteredTasks) map[task.status].push(task);
    return map;
  }, [filteredTasks]);

  const visibleStatuses =
    statusFilter === "all" ? TASK_STATUSES : [statusFilter];

  const sprintResponsibilities = useMemo(
    () =>
      selectedSprint
        ? state.responsibilities.filter((item) => item.sprintId === selectedSprint.id)
        : [],
    [state.responsibilities, selectedSprint],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
  );

  const collisionDetection = useCallback<CollisionDetection>((args) => {
    const pointerCollisions = pointerWithin(args);
    if (pointerCollisions.length > 0) return pointerCollisions;
    return rectIntersection(args);
  }, []);

  const clearFilters = () => {
    setAssigneeFilter("all");
    setResponsibilityFilter("all");
    setPriorityFilter("all");
    setStatusFilter("all");
    setBlockedOnly(false);
    setSearch("");
  };

  const handleDragStart = (event: DragStartEvent) => {
    setActiveId(String(event.active.id));
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveId(null);
    const taskId = String(event.active.id);
    const overId = event.over?.id;
    if (!canEdit || typeof overId !== "string" || !overId.startsWith("col_")) return;
    const target = overId.slice(4) as TaskStatus;
    const task = state.tasks.find((item) => item.id === taskId);
    if (!task || task.status === target) return;
    if (!canMoveTask(task, actor)) {
      toast.error(
        task.assigneeId
          ? "Only the assignee can move this task forward."
          : "Only a lead developer can move an unassigned task.",
      );
      return;
    }
    const result = await state.moveTask(taskId, target);
    if (!result.ok) {
      toast.error(result.message ?? "Could not move the task.");
      return;
    }
    if (result.message) toast.success(result.message);
    else if (target === "done") toast.success(`${task.key} moved to Done.`);
  };

  const activeTask = activeId
    ? state.tasks.find((task) => task.id === activeId)
    : undefined;

  const handleCreatedTask = (taskId: string) => {
    updateParams({ task: taskId });
  };

  // Empty world: no sprint exists at all.
  if (!selectedSprint) {
    return (
      <>
        <PageHeader
          eyebrow={
            activeTeam
              ? `Sprint board · ${activeTeam.name}${activeProject ? ` · ${activeProject.name}` : ""}`
              : "Sprint board"
          }
          title="Define the destination."
          description={
            activeTeam
              ? `There's no sprint in ${activeProject ? activeProject.name : "this project"} yet. Create the first one, assign responsibilities, and let the team shape the journey.`
              : "There's no team yet. Create a team in Workspace before creating its first sprint."
          }
          actions={
            can(actor.role, "manage_sprints") ? (
              <Button variant="primary" onClick={() => updateParams({ newSprint: "1" })}>
                <Plus aria-hidden="true" />
                New sprint
              </Button>
            ) : undefined
          }
        />
        {activeTeam ? (
          <GlassPanel as="section" className="mb-4 p-3" aria-label="Project controls">
            <ProjectSwitcher
              onChanged={() => updateParams({ newSprint: null, task: null, sprint: null })}
            />
          </GlassPanel>
        ) : null}
        <GlassPanel className="">
          <EmptyState
            icon={CalendarDays}
            title="No sprints yet"
            description="A sprint starts with outcomes, not a backlog full of instructions. Create the first one to open the board."
          />
        </GlassPanel>
        <NewSprintDialog
          open={sprintDialogOpen}
          onOpenChange={(open) => updateParams({ newSprint: open ? "1" : null })}
        />
        <NewTaskDialog
          open={taskDialog.open}
          onOpenChange={(open) => setTaskDialog((current) => ({ ...current, open }))}
        />
      </>
    );
  }

  const isCompleted = selectedSprint.status !== "active";
  const daysLeft = getSprintDaysLeft(selectedSprint, state.demoNow);
  const objectiveRows = getObjectiveRows(state, selectedSprint);
  const totalShown = filteredTasks.length;
  const totalInSprint = sprintTasks.length;
  const canCreateSprint = can(actor.role, "manage_sprints");
  const showNewSprint = searchParams.get("newSprint") === "1";

  return (
    <>
      <PageHeader
        eyebrow={`${activeTeam?.name ?? "No team"}${activeProject ? ` · ${activeProject.name}` : ""} · ${selectedSprint.code} · ${formatDateRange(selectedSprint.startDate, selectedSprint.endDate)}${isCompleted ? " · Completed" : daysLeft === 0 ? " · Closes today" : ` · ${daysLeft} days left`}`}
        title="Board"
        description={
          isCompleted
            ? "This sprint is complete and read-only."
            : canEdit
              ? "Only the assignee can move a task forward. Open a task for detail."
              : "Read-only board. Open a task for detail."
        }
        actions={
          <>
            {canCreateSprint ? (
              <Button variant="ghost" onClick={() => updateParams({ newSprint: "1" })}>
                <Plus aria-hidden="true" />
                New sprint
              </Button>
            ) : null}
            {canEdit ? (
              <Button
                variant="primary"
                onClick={() => setTaskDialog({ open: true, defaultStatus: "todo" })}
              >
                <Plus aria-hidden="true" />
                Add task
              </Button>
            ) : null}
          </>
        }
      />

      {isCompleted ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-info/20 bg-info/[0.05] px-4 py-2.5">
          <p className="text-xs text-muted">
            <span className="font-medium text-ink">Read-only.</span> Switch to the active sprint
            to edit.
          </p>
          {activeSprint && activeSprint.id !== selectedSprint.id ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => updateParams({ sprint: null, task: null })}
            >
              Back to {activeSprint.code}
            </Button>
          ) : null}
        </div>
      ) : null}

      <GlassPanel as="section" className="p-3" aria-label="Board controls">
        <div className="flex flex-wrap items-center gap-2">
          <ProjectSwitcher
            onChanged={() => updateParams({ sprint: null, task: null, newSprint: null })}
          />
          <div className="relative min-w-[150px] flex-1 sm:w-56 sm:flex-none">
            <label htmlFor="board-search" className="sr-only">
              Search tasks
            </label>
            <Input
              id="board-search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search tasks…"
              className="h-8 pr-8 text-xs"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-faint hover:text-ink"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="w-[184px] shrink-0">
            <label htmlFor="filter-sprint" className="sr-only">
              Sprint
            </label>
            <Select
              id="filter-sprint"
              value={selectedSprint.id}
              onChange={(event) =>
                updateParams({
                  sprint:
                    event.target.value === activeSprint?.id ? null : event.target.value,
                  task: null,
                })
              }
              className="h-8 w-full text-xs"
            >
              {sprintsSorted.map((sprint) => (
                <option key={sprint.id} value={sprint.id}>
                  {sprint.code} · {sprint.name.split("—")[0].trim()} ({sprint.status})
                </option>
              ))}
            </Select>
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            aria-expanded={filtersOpen}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
              filtersOpen || hiddenFilterCount > 0
                ? "bg-tint/[0.07] text-ink"
                : "text-muted hover:bg-tint/[0.05] hover:text-ink",
            )}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Filters
            {hiddenFilterCount > 0 ? (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-mint/15 px-1 font-mono text-[9px] text-mint">
                {hiddenFilterCount}
              </span>
            ) : null}
          </button>

          <button
            type="button"
            onClick={() => setObjectivesOpen((open) => !open)}
            aria-expanded={objectivesOpen}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
              objectivesOpen
                ? "bg-tint/[0.07] text-ink"
                : "text-muted hover:bg-tint/[0.05] hover:text-ink",
            )}
          >
            Objectives
            <span className="text-faint">
              {objectiveRows.filter((row) => row.status === "done").length}/{objectiveRows.length}
            </span>
          </button>

          <div className="ml-auto flex items-center gap-3">
            {filtersActive ? (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-md text-xs text-faint transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                Clear
              </button>
            ) : null}
            <span className="hidden text-xs text-faint lg:inline">
              {totalShown} of {totalInSprint}
            </span>
          </div>
        </div>

        {objectivesOpen ? (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
            {objectiveRows.map((row) => (
              <ObjectiveChip key={row.objective.id} row={row} />
            ))}
          </div>
        ) : null}

        {filtersOpen ? (
          <div className="mt-3 border-t border-line pt-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="filter-assignee" className="mb-1.5 block text-[11px] text-faint">
                  Developer
                </label>
                <Select
                  id="filter-assignee"
                  value={assigneeFilter}
                  onChange={(event) => setAssigneeFilter(event.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="all">All developers</option>
                  {developers.map((developer) => (
                    <option key={developer.id} value={developer.id}>
                      {developer.name}
                    </option>
                  ))}
                  <option value="unassigned">Unassigned</option>
                </Select>
              </div>
              <div>
                <label
                  htmlFor="filter-responsibility"
                  className="mb-1.5 block text-[11px] text-faint"
                >
                  Responsibility
                </label>
                <Select
                  id="filter-responsibility"
                  value={responsibilityFilter}
                  onChange={(event) => setResponsibilityFilter(event.target.value)}
                  className="h-8 text-xs"
                >
                  <option value="all">All responsibilities</option>
                  {sprintResponsibilities.map((responsibility) => (
                    <option key={responsibility.id} value={responsibility.id}>
                      {getUserName(state, responsibility.userId)} · {responsibility.title}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="filter-priority" className="mb-1.5 block text-[11px] text-faint">
                  Priority
                </label>
                <Select
                  id="filter-priority"
                  value={priorityFilter}
                  onChange={(event) =>
                    setPriorityFilter(event.target.value as "all" | Priority)
                  }
                  className="h-8 text-xs"
                >
                  <option value="all">Any priority</option>
                  {Object.entries(PRIORITY_META).map(([value, meta]) => (
                    <option key={value} value={value}>
                      {meta.label}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="filter-status" className="mb-1.5 block text-[11px] text-faint">
                  Status
                </label>
                <Select
                  id="filter-status"
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as "all" | TaskStatus)
                  }
                  className="h-8 text-xs"
                >
                  <option value="all">All columns</option>
                  {TASK_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {TASK_STATUS_META[status].label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setBlockedOnly((current) => !current)}
                aria-pressed={blockedOnly}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
                  blockedOnly
                    ? "border-coral/35 bg-coral/10 text-coral"
                    : "border-line text-muted hover:border-line-strong hover:text-ink",
                )}
              >
                <AlertTriangle className="size-3" aria-hidden="true" />
                Blocked only
              </button>
              <span className="text-xs text-faint">
                {totalShown} of {totalInSprint} tasks shown
              </span>
            </div>
          </div>
        ) : null}
      </GlassPanel>

      <p className="mt-2 text-xs text-faint lg:hidden">
        Swipe sideways for more columns.
      </p>

      {/* Board */}
      {canEdit ? (
        <DndContext
          sensors={sensors}
          collisionDetection={collisionDetection}
          onDragStart={handleDragStart}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <BoardColumns
            visibleStatuses={visibleStatuses}
            tasksByStatus={tasksByStatus}
            canEdit={canEdit}
            filtersActive={filtersActive}
            assigneeFilter={assigneeFilter}
            onOpenTask={(taskId) => updateParams({ task: taskId })}
            onCreateTask={(status) => setTaskDialog({ open: true, defaultStatus: status })}
            stateTasks={sprintTasks}
          />
          <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.22,1,0.36,1)" }}>
            {activeTask ? <TaskCardOverlay task={activeTask} /> : null}
          </DragOverlay>
        </DndContext>
      ) : (
        <BoardColumns
          visibleStatuses={visibleStatuses}
          tasksByStatus={tasksByStatus}
          canEdit={false}
          filtersActive={filtersActive}
          assigneeFilter={assigneeFilter}
          onOpenTask={(taskId) => updateParams({ task: taskId })}
          onCreateTask={() => undefined}
          stateTasks={sprintTasks}
        />
      )}

      <TaskDetailSheet
        taskId={selectedTaskId}
        onOpenChange={(open) => {
          if (!open) updateParams({ task: null });
        }}
      />

      <NewTaskDialog
        open={taskDialog.open}
        onOpenChange={(open) => setTaskDialog((current) => ({ ...current, open }))}
        defaultStatus={taskDialog.defaultStatus}
        onCreated={handleCreatedTask}
      />

      {canCreateSprint ? (
        <NewSprintDialog
          open={showNewSprint}
          onOpenChange={(open) => {
            updateParams({ newSprint: open ? "1" : null });
            if (!open) {
              setAssigneeFilter("all");
              setResponsibilityFilter("all");
              setPriorityFilter("all");
              setStatusFilter("all");
              setBlockedOnly(false);
              setSearch("");
            }
          }}
        />
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Columns
// ---------------------------------------------------------------------------

function BoardColumns({
  visibleStatuses,
  tasksByStatus,
  canEdit,
  filtersActive,
  assigneeFilter,
  onOpenTask,
  onCreateTask,
  stateTasks,
}: {
  visibleStatuses: TaskStatus[];
  tasksByStatus: Record<TaskStatus, Task[]>;
  canEdit: boolean;
  filtersActive: boolean;
  assigneeFilter: string;
  onOpenTask: (taskId: string) => void;
  onCreateTask: (status: TaskStatus) => void;
  stateTasks: Task[];
}) {
  return (
    <div className="no-scrollbar -mx-1 mt-3 overflow-x-auto px-1 pb-2">
      <div className="flex items-stretch gap-2.5">
        {visibleStatuses.map((status) => (
          <BoardColumn
            key={status}
            status={status}
            tasks={tasksByStatus[status]}
            canEdit={canEdit}
            filtersActive={filtersActive}
            onOpenTask={onOpenTask}
            onCreateTask={onCreateTask}
            stateTasks={stateTasks}
            assigneeFilter={assigneeFilter}
          />
        ))}
      </div>
    </div>
  );
}

function BoardColumn({
  status,
  tasks,
  canEdit,
  filtersActive,
  onOpenTask,
  onCreateTask,
  stateTasks,
  assigneeFilter,
}: {
  status: TaskStatus;
  tasks: Task[];
  canEdit: boolean;
  filtersActive: boolean;
  onOpenTask: (taskId: string) => void;
  onCreateTask: (status: TaskStatus) => void;
  stateTasks: Task[];
  assigneeFilter: string;
}) {
  const state = useAppStore();
  const { setNodeRef, isOver } = useDroppable({
    id: `col_${status}`,
    disabled: !canEdit,
  });
  const meta = TASK_STATUS_META[status];
  const totalInColumn = stateTasks.filter((task) => task.status === status).length;
  const list = tasks;
  const today = dateOnly(state.demoNow);
  return (
    <GlassPanel
      as="section"
      ref={setNodeRef}
      radius={22}
      aria-label={`${meta.label} column, ${list.length} tasks shown`}
      className={cn(
        "flex min-h-[520px] min-w-[224px] flex-1 flex-col transition-[outline-color] duration-150",
        isOver && canEdit && "outline outline-2 -outline-offset-2 outline-mint/60",
      )}
    >
      <header className="flex items-center justify-between gap-2 px-3 pb-3 pt-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn("size-2 shrink-0 rounded-full", meta.dot)} aria-hidden="true" />
          <h2 className="truncate text-[12.5px] font-medium tracking-[-0.005em] text-ink">
            {meta.label}
          </h2>
          <span className="font-mono text-[10px] tabular-nums text-faint">
            {list.length}
          </span>
          {filtersActive && totalInColumn !== list.length ? (
            <span className="font-mono text-[9px] text-faint">of {totalInColumn}</span>
          ) : null}
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => onCreateTask(status)}
            aria-label={`Add task to ${meta.label}`}
            className="inline-flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-tint/[0.07] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
          >
            <Plus className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </header>

      <div className="flex flex-1 flex-col gap-2.5 px-2 pb-2">
        {list.length === 0 ? (
          <div
            className={cn(
              "flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed px-4 py-10 text-center",
              isOver && canEdit ? "border-mint/35" : "border-line",
            )}
          >
            <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-faint">
              {filtersActive ? "No matches" : "Open space"}
            </span>
            <p className="mt-1.5 max-w-[180px] text-[11.5px] leading-relaxed text-faint">
              {filtersActive
                ? "No tasks in this column match the current filters."
                : COLUMN_EMPTY[status]}
            </p>
          </div>
        ) : (
          list.map((task) => (
            <TaskCard
              key={task.id}
              task={task}
              canEdit={canEdit}
              today={today}
              assigneeFilter={assigneeFilter}
              onOpenTask={onOpenTask}
            />
          ))
        )}

        {canEdit ? (
          <button
            type="button"
            onClick={() => onCreateTask(status)}
            className="mt-auto flex h-9 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line text-[11.5px] text-faint transition-colors hover:border-line-strong hover:bg-tint/[0.035] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Add task
          </button>
        ) : null}
      </div>
    </GlassPanel>
  );
}

// ---------------------------------------------------------------------------
// Cards
// ---------------------------------------------------------------------------

function TaskCard({
  task,
  canEdit,
  today,
  assigneeFilter,
  onOpenTask,
}: {
  task: Task;
  canEdit: boolean;
  today: string;
  assigneeFilter: string;
  onOpenTask: (taskId: string) => void;
}) {
  const state = useAppStore();
  const actor = getCurrentUser(state);
  const canMove = canEdit && canMoveTask(task, actor);
  const assignee = getUser(state, task.assigneeId);
  const responsibility = state.responsibilities.find(
    (item) => item.id === task.responsibilityId,
  );
  const blockers = getOpenBlockersForTask(state, task.id);
  const commentCount = state.taskUpdates.filter(
    (update) => update.taskId === task.id && update.kind === "comment",
  ).length;
  const subtasksDone = task.subtasks.filter((item) => item.done).length;
  const overdue = Boolean(task.dueDate && task.status !== "done" && task.dueDate < today);
  const { listeners, setNodeRef, isDragging } = useDraggable({
    id: task.id,
    disabled: !canMove,
  });

  return (
    <article
      ref={setNodeRef}
      className={cn(
        "group relative rounded-xl border border-line bg-raised p-3 shadow-[0_10px_28px_-24px_var(--shadow-color)] transition-[border-color,box-shadow,opacity,transform] duration-150 hover:-translate-y-px hover:border-line-strong hover:shadow-[0_16px_32px_-24px_var(--shadow-color)]",
        isDragging && "opacity-35",
        assigneeFilter !== "all" && task.assigneeId === assigneeFilter && "border-mint/20",
      )}
    >
      <div className="flex items-center justify-between gap-1">
        <div className="flex min-w-0 items-center gap-2">
          <span className="font-mono text-[10px] font-medium tracking-[0.05em] text-muted">
            {task.key}
          </span>
          <PriorityBadge priority={task.priority} />
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {canMove ? (
            <span
              aria-hidden="true"
              {...listeners}
              className="-mr-0.5 inline-flex size-6 cursor-grab touch-none items-center justify-center rounded-md text-faint transition-colors hover:bg-tint/[0.07] hover:text-muted active:cursor-grabbing"
              title="Drag your task to move it. Keyboard and touch users can use the menu."
            >
              <GripVertical className="size-3.5" />
            </span>
          ) : null}
          <CardMoveMenu task={task} canEdit={canEdit} canMove={canMove} />
        </div>
      </div>

      <button
        type="button"
        onClick={() => onOpenTask(task.id)}
        className="mt-2 block w-full rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
      >
        <span className="line-clamp-2 text-[13px] font-medium leading-snug text-ink">
          {task.title}
        </span>
      </button>

      {task.selfInitiated || blockers.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {blockers.length > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-coral/25 bg-coral/10 px-1.5 py-0.5 text-[10.5px] font-medium leading-none text-coral">
              <AlertTriangle className="size-2.5" aria-hidden="true" />
              Blocked
            </span>
          ) : null}
          {task.selfInitiated ? (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-violet/20 bg-violet/10 px-1.5 py-0.5 text-[10.5px] font-medium leading-none text-violet"
              title="Self-initiated improvement"
            >
              <Lightbulb className="size-2.5" aria-hidden="true" />
              Self-started
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 flex items-end justify-between gap-2 border-t border-line/80 pt-2.5">
        <div className="min-w-0 flex-1 space-y-1.5">
          {responsibility ? (
            <ResponsibilityChip
              title={responsibility.title}
              color={responsibility.color}
              className="max-w-full text-[10.5px]"
            />
          ) : (
            <span className="text-[10.5px] text-faint">No responsibility linked</span>
          )}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            {task.dueDate ? (
              <span
                className={cn(
                  "inline-flex items-center gap-1 font-mono text-[9.5px]",
                  overdue ? "text-coral" : "text-faint",
                )}
              >
                <CalendarDays className="size-2.5" aria-hidden="true" />
                {fmtDate(task.dueDate, "d MMM")}
              </span>
            ) : null}
            {task.subtasks.length > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-faint">
                <ListChecks className="size-2.5" aria-hidden="true" />
                {subtasksDone}/{task.subtasks.length}
              </span>
            ) : null}
            {task.links.length > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-faint">
                <Link2 className="size-2.5" aria-hidden="true" />
                {task.links.length}
              </span>
            ) : null}
            {commentCount > 0 ? (
              <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-faint">
                <span className="inline-block size-2.5 rounded-full border border-faint/60" aria-hidden="true" />
                {commentCount}
              </span>
            ) : null}
          </div>
        </div>
        {assignee ? (
          <Avatar
            name={assignee.name}
            tone={assignee.avatarTone}
            size="sm"
            title={assignee.name}
            className="shrink-0"
          />
        ) : (
          <span
            className="inline-flex size-7 shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong font-mono text-[10px] text-faint"
            title="Unassigned"
            aria-label="Unassigned"
          >
            ?
          </span>
        )}
      </div>
    </article>
  );
}

function TaskCardOverlay({ task }: { task: Task }) {
  const state = useAppStore();
  const assignee = getUser(state, task.assigneeId);
  const responsibility = state.responsibilities.find(
    (item) => item.id === task.responsibilityId,
  );
  return (
    <article className="w-[268px] rotate-[1.25deg] rounded-xl border border-mint/30 bg-raised p-3 shadow-[0_28px_60px_-20px_var(--shadow-color)]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] font-medium tracking-[0.05em] text-mint">
            {task.key}
          </span>
          <PriorityBadge priority={task.priority} />
        </div>
        <GripVertical className="size-3.5 text-mint" aria-hidden="true" />
      </div>
      <p className="mt-2 line-clamp-2 text-[13px] font-medium leading-snug text-ink">
        {task.title}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line/80 pt-2.5">
        {responsibility ? (
          <ResponsibilityChip
            title={responsibility.title}
            color={responsibility.color}
            className="text-[10.5px]"
          />
        ) : (
          <span className="text-[10.5px] text-faint">No responsibility linked</span>
        )}
        {assignee ? (
          <Avatar name={assignee.name} tone={assignee.avatarTone} size="sm" />
        ) : (
          <span className="inline-flex size-7 items-center justify-center rounded-full border border-dashed border-line-strong font-mono text-[10px] text-faint">
            ?
          </span>
        )}
      </div>
    </article>
  );
}

function CardMoveMenu({
  task,
  canEdit,
  canMove,
}: {
  task: Task;
  canEdit: boolean;
  canMove: boolean;
}) {
  const state = useAppStore();
  const assignee = getUser(state, task.assigneeId);
  const moveTo = async (status: TaskStatus) => {
    if (status === task.status) return;
    const result = await state.moveTask(task.id, status);
    if (!result.ok) {
      toast.error(result.message ?? "Could not move the task.");
      return;
    }
    if (result.message) toast.success(result.message);
    else if (status === "done") toast.success(`${task.key} moved to Done.`);
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Actions for ${task.key}`}
          className="inline-flex size-6 items-center justify-center rounded-md text-faint transition-colors hover:bg-tint/[0.07] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
        >
          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true" fill="currentColor">
            <circle cx="3" cy="8" r="1.2" />
            <circle cx="8" cy="8" r="1.2" />
            <circle cx="13" cy="8" r="1.2" />
          </svg>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[11.5rem]">
        <DropdownMenuLabel>{task.key}</DropdownMenuLabel>
        {canEdit ? (
          <>
            <DropdownMenuItem disabled className="text-[11px] text-faint">
              <span className={cn("size-1.5 rounded-full", TASK_STATUS_META[task.status].dot)} aria-hidden="true" />
              Now in {TASK_STATUS_META[task.status].label}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {canMove ? (
              TASK_STATUSES.filter((status) => status !== task.status).map((status) => (
                <DropdownMenuItem key={status} onSelect={() => moveTo(status)}>
                  <span className={cn("size-1.5 rounded-full", TASK_STATUS_META[status].dot)} aria-hidden="true" />
                  <span className="flex-1">Move to {TASK_STATUS_META[status].label}</span>
                </DropdownMenuItem>
              ))
            ) : (
              <DropdownMenuItem disabled className="whitespace-normal text-[11px] leading-relaxed text-faint">
                {task.assigneeId
                  ? `Only ${assignee?.name ?? "the assignee"} can move this task.`
                  : "Only a lead developer can move unassigned work."}
              </DropdownMenuItem>
            )}
          </>
        ) : (
          <DropdownMenuItem disabled className="text-[11px] text-faint">
            Read-only view
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ObjectiveChip({ row }: { row: ObjectiveRow }) {
  const done = row.status === "done";
  const atRisk = row.status === "at_risk";
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] leading-snug",
        done
          ? "border-mint/20 bg-mint/[0.055] text-ink"
          : atRisk
            ? "border-coral/25 bg-coral/[0.055] text-ink"
            : "border-line bg-tint/[0.03] text-muted",
      )}
      title={`${row.objective.title} — ${row.progress}%`}
    >
      {done ? (
        <CheckCircle2 className="size-3.5 shrink-0 text-mint" aria-label="Delivered" />
      ) : atRisk ? (
        <AlertTriangle className="size-3.5 shrink-0 text-coral" aria-label="At risk" />
      ) : (
        <CircleDot className="size-3.5 shrink-0 text-info" aria-label="On track" />
      )}
      <span className="truncate">{row.objective.title}</span>
      <span
        className={cn(
          "font-mono text-[9.5px] tabular-nums",
          done ? "text-mint" : atRisk ? "text-coral" : "text-faint",
        )}
      >
        {row.progress}%
      </span>
    </span>
  );
}
