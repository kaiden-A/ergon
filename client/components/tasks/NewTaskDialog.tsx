"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FillForMe } from "@/components/common/FillForMe";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  getActiveSprint,
  getCurrentUser,
  getDevelopers,
  getResponsibilitiesForUser,
} from "@/lib/domain";
import { suggestTask } from "@/lib/drafts";
import { isDeveloperRole } from "@/lib/permissions";
import { PRIORITY_META, TASK_STATUS_META } from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { Priority, TaskStatus } from "@/lib/types";

const CREATABLE_STATUSES: TaskStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
];

export function NewTaskDialog({
  open,
  onOpenChange,
  defaultStatus = "todo",
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultStatus?: TaskStatus;
  onCreated?: (taskId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <NewTaskForm
          defaultStatus={defaultStatus}
          onClose={() => onOpenChange(false)}
          onCreated={onCreated}
        />
      </DialogContent>
    </Dialog>
  );
}

function NewTaskForm({
  defaultStatus,
  onClose,
  onCreated,
}: {
  defaultStatus: TaskStatus;
  onClose: () => void;
  onCreated?: (taskId: string) => void;
}) {
  const state = useAppStore();
  const actor = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  const developers = getDevelopers(state);
  const responsibilities = sprint
    ? state.responsibilities.filter((item) => item.sprintId === sprint.id)
    : [];

  // The form mounts fresh every time the dialog opens, so these are safe initial values.
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<TaskStatus>(
    CREATABLE_STATUSES.includes(defaultStatus) ? defaultStatus : "todo",
  );
  const [priority, setPriority] = useState<Priority>("medium");
  const [assigneeId, setAssigneeId] = useState(
    isDeveloperRole(actor.role) ? actor.id : "",
  );
  const [responsibilityId, setResponsibilityId] = useState("");
  const [objectiveId, setObjectiveId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [selfInitiated, setSelfInitiated] = useState(false);
  const [error, setError] = useState("");

  const actorResponsibilities = getResponsibilitiesForUser(
    state,
    assigneeId,
    sprint?.id,
  );

  const fillDraft = () => {
    const suggestion = suggestTask(state);
    const needsTitle = !title.trim();
    const needsDescription = !description.trim();
    const needsAssignee = !assigneeId && Boolean(suggestion.assigneeId);
    const needsResponsibility = !responsibilityId && Boolean(suggestion.responsibilityId);
    const needsObjective = !objectiveId && Boolean(suggestion.objectiveId);
    const needsDueDate = !dueDate && Boolean(suggestion.dueDate);
    if (
      !needsTitle &&
      !needsDescription &&
      !needsAssignee &&
      !needsResponsibility &&
      !needsObjective &&
      !needsDueDate
    ) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsTitle) setTitle(suggestion.title);
    if (needsDescription) setDescription(suggestion.description);
    if (needsAssignee) setAssigneeId(suggestion.assigneeId);
    if (needsResponsibility) setResponsibilityId(suggestion.responsibilityId);
    if (needsObjective) setObjectiveId(suggestion.objectiveId);
    if (needsDueDate) setDueDate(suggestion.dueDate);
    if (error) setError("");
    toast.success("Task draft filled. Edit anything you like.");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sprint) {
      setError("There is no active sprint to add this task to.");
      return;
    }
    if (!title.trim()) {
      setError("Give the task a clear title.");
      return;
    }
    const result = await state.addTask({
      title,
      description,
      status,
      priority,
      assigneeId: assigneeId || undefined,
      responsibilityId: responsibilityId || undefined,
      objectiveId: objectiveId || undefined,
      dueDate: dueDate || undefined,
      selfInitiated,
      sprintId: sprint.id,
    });
    if (!result.ok) {
      setError(result.message ?? "The task could not be created.");
      return;
    }
    toast.success(result.message ?? "Task created.");
    onClose();
    if (result.id) onCreated?.(result.id);
  };

  return (
    <>
      <DialogHeader
        eyebrow={
          sprint
            ? `${sprint.code} · ${sprint.name.split("—")[0].trim()}`
            : "Sprint board"
        }
        title="Add a task"
        description="A task is the work itself. Link it to a responsibility or commitment when that helps tell the story."
      />
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <FillForMe onFill={fillDraft} />
        <Field label="Title" htmlFor="new-task-title" error={error || undefined}>
          <Input
            id="new-task-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Add keyboard shortcuts to the filter bar"
            autoFocus
          />
        </Field>

        <Field label="Description" htmlFor="new-task-description" optional>
          <Textarea
            id="new-task-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Context, constraints, or a useful definition of done."
            className="min-h-20"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Column" htmlFor="new-task-status">
            <Select
              id="new-task-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as TaskStatus)}
            >
              {CREATABLE_STATUSES.map((item) => (
                <option key={item} value={item}>
                  {TASK_STATUS_META[item].label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" htmlFor="new-task-priority">
            <Select
              id="new-task-priority"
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
          <Field label="Assignee" htmlFor="new-task-assignee">
            <Select
              id="new-task-assignee"
              value={assigneeId}
              onChange={(event) => {
                setAssigneeId(event.target.value);
                setResponsibilityId("");
              }}
            >
              <option value="">Unassigned</option>
              {developers.map((developer) => (
                <option key={developer.id} value={developer.id}>
                  {developer.name} · {developer.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Due date" htmlFor="new-task-due" optional>
            <Input
              id="new-task-due"
              type="date"
              value={dueDate}
              onChange={(event) => setDueDate(event.target.value)}
              min={sprint?.startDate}
              max={sprint?.endDate}
            />
          </Field>
          <Field label="Responsibility" htmlFor="new-task-responsibility" optional>
            <Select
              id="new-task-responsibility"
              value={responsibilityId}
              onChange={(event) => setResponsibilityId(event.target.value)}
            >
              <option value="">No responsibility linked</option>
              {(assigneeId ? actorResponsibilities : responsibilities).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                  {item.origin === "self_initiated" ? " · self-initiated" : ""}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Sprint objective" htmlFor="new-task-objective" optional>
            <Select
              id="new-task-objective"
              value={objectiveId}
              onChange={(event) => setObjectiveId(event.target.value)}
            >
              <option value="">Not linked yet</option>
              {sprint?.objectives.map((objective) => (
                <option key={objective.id} value={objective.id}>
                  {objective.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
          <div>
            <p className="text-xs font-medium text-ink">Self-initiated improvement</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Turn this on when you spotted the work yourself. It still sits inside your
              responsibility — it just makes initiative visible.
            </p>
          </div>
          <Switch
            checked={selfInitiated}
            onCheckedChange={setSelfInitiated}
            label="Mark as self-initiated improvement"
          />
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            <Plus aria-hidden="true" />
            Add task
          </Button>
        </div>
      </form>
    </>
  );
}
