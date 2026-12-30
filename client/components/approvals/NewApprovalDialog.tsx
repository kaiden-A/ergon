"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FillForMe } from "@/components/common/FillForMe";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import {
  getActiveSprint,
  getCurrentUser,
  getUserName,
} from "@/lib/domain";
import { suggestApprovalRequest } from "@/lib/drafts";
import {
  APPROVAL_KIND_LABELS,
  TASK_STATUS_META,
} from "@/lib/format";
import { isDeveloperRole } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { Approval, ApprovalKind, Task } from "@/lib/types";

const KINDS: ApprovalKind[] = [
  "scope_change",
  "new_feature",
  "architecture",
  "cost",
  "production",
];

export function NewApprovalDialog({
  open,
  onOpenChange,
  prefillTaskId,
  prefillApproval,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  prefillTaskId?: string | null;
  prefillApproval?: Approval | null;
  onCreated?: (approvalId: string) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0">
        <ApprovalRequestForm
          key={prefillApproval?.id ?? prefillTaskId ?? "blank"}
          prefillTaskId={prefillTaskId}
          prefillApproval={prefillApproval}
          onClose={() => onOpenChange(false)}
          onCreated={onCreated}
        />
      </DialogContent>
    </Dialog>
  );
}

function ApprovalRequestForm({
  prefillTaskId,
  prefillApproval,
  onClose,
  onCreated,
}: {
  prefillTaskId?: string | null;
  prefillApproval?: Approval | null;
  onClose: () => void;
  onCreated?: (approvalId: string) => void;
}) {
  const state = useAppStore();
  const actor = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  const sourceTask = prefillTaskId
    ? state.tasks.find((task) => task.id === prefillTaskId)
    : undefined;
  const source = prefillApproval;

  const relatedTaskOptions: Task[] = sprint
    ? state.tasks.filter(
        (task) =>
          task.sprintId === sprint.id &&
          (isDeveloperRole(actor.role) ? task.assigneeId === actor.id : true),
      )
    : [];

  const defaultRelatedTaskId = source?.relatedTaskId ?? sourceTask?.id ?? "";
  const defaultDescription = source
    ? source.description
    : sourceTask
      ? `Related to ${sourceTask.key} — ${sourceTask.title}.`
      : "";

  const [kind, setKind] = useState<ApprovalKind>(source?.kind ?? "scope_change");
  const [title, setTitle] = useState(source?.title ?? "");
  const [description, setDescription] = useState(defaultDescription);
  const [reason, setReason] = useState(source?.reason ?? "");
  const [impact, setImpact] = useState(source?.impact ?? "");
  const [effort, setEffort] = useState(source?.effort ?? "");
  const [relatedTaskId, setRelatedTaskId] = useState(defaultRelatedTaskId);
  const [error, setError] = useState("");

  const fillDraft = () => {
    const suggestion = suggestApprovalRequest(sourceTask);
    const needsTitle = !title.trim();
    const needsDescription = !description.trim();
    const needsReason = !reason.trim();
    const needsImpact = !impact.trim();
    const needsEffort = !effort.trim();
    const needsTask = !relatedTaskId && Boolean(suggestion.relatedTaskId);
    if (
      !needsTitle &&
      !needsDescription &&
      !needsReason &&
      !needsImpact &&
      !needsEffort &&
      !needsTask
    ) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsTitle) setTitle(suggestion.title);
    if (needsDescription) setDescription(suggestion.description);
    if (needsReason) setReason(suggestion.reason);
    if (needsImpact) setImpact(suggestion.impact);
    if (needsEffort) setEffort(suggestion.effort);
    if (needsTask) setRelatedTaskId(suggestion.relatedTaskId);
    if (error) setError("");
    toast.success("Request draft filled. Edit anything you like.");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!sprint) {
      setError("There is no active sprint for this request.");
      return;
    }
    if (!title.trim() || !description.trim() || !reason.trim() || !impact.trim() || !effort.trim()) {
      setError("Fill in every field so the trade-off is clear to someone reading it cold.");
      return;
    }
    const result = await state.createApproval({
      kind,
      title,
      description,
      reason,
      impact,
      effort,
      sprintId: sprint.id,
      relatedTaskId: relatedTaskId || undefined,
    });
    if (!result.ok) {
      setError(result.message ?? "Could not send the request.");
      return;
    }
    toast.success(
      prefillApproval
        ? "Revised request sent. Your supervisor has been notified."
        : "Request sent. Your supervisor has been notified.",
    );
    if (result.id && onCreated) {
      // The parent uses this to select the new request and clear the "new" URL flag.
      onCreated(result.id);
    } else {
      onClose();
    }
  };

  return (
    <>
      <div className="border-b border-line px-5 pb-5 pt-5 pr-14 sm:px-6 sm:pt-6">
        <DialogHeader
          eyebrow={
            prefillApproval
              ? `Revise request · ${sprint?.code ?? "Sprint"}`
              : `Approval request · ${sprint?.code ?? "Sprint"}`
          }
          title={prefillApproval ? "Reshape the proposal." : "Make the trade-off visible."}
          description="Use this for scope, architecture, meaningful cost, production risk, or a significant new feature. Ordinary tasks and internal implementation choices never need approval."
        />
      </div>

      <form onSubmit={submit} className="max-h-[68vh] space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
        <FillForMe onFill={fillDraft} />
        {prefillApproval ? (
          <div className="rounded-xl border border-amber/20 bg-amber/[0.05] px-3.5 py-3 text-xs leading-relaxed text-muted">
            <span className="font-medium text-ink">Previous feedback is preserved in history.</span>{" "}
            Adjust the details below and send a fresh version. The original request stays on
            record.
          </div>
        ) : null}

        <div className="grid gap-4 sm:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <Field label="Request title" htmlFor="approval-title">
            <Input
              id="approval-title"
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. Add an event analytics dashboard to the sprint"
              autoFocus
            />
          </Field>
          <Field label="Category" htmlFor="approval-kind">
            <Select
              id="approval-kind"
              value={kind}
              onChange={(event) => setKind(event.target.value as ApprovalKind)}
            >
              {KINDS.map((item) => (
                <option key={item} value={item}>
                  {APPROVAL_KIND_LABELS[item]}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        <Field label="What are you proposing?" htmlFor="approval-description">
          <Textarea
            id="approval-description"
            value={description}
            onChange={(event) => {
              setDescription(event.target.value);
              if (error) setError("");
            }}
            placeholder="Describe the change in plain language. What would be different?"
            className="min-h-20"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Why this, why now?" htmlFor="approval-reason">
            <Textarea
              id="approval-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                if (error) setError("");
              }}
              placeholder="What did you learn that makes this worth doing now?"
              className="min-h-24"
            />
          </Field>
          <Field label="Expected impact" htmlFor="approval-impact">
            <Textarea
              id="approval-impact"
              value={impact}
              onChange={(event) => {
                setImpact(event.target.value);
                if (error) setError("");
              }}
              placeholder="What does it add, cost, or pull away from? Be honest about the trade-off."
              className="min-h-24"
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Estimated effort" htmlFor="approval-effort">
            <Input
              id="approval-effort"
              value={effort}
              onChange={(event) => {
                setEffort(event.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. 6–8 hours"
            />
          </Field>
          <Field label="Related task" htmlFor="approval-task" optional>
            <Select
              id="approval-task"
              value={relatedTaskId}
              onChange={(event) => setRelatedTaskId(event.target.value)}
            >
              <option value="">Not tied to a specific task</option>
              {relatedTaskOptions.map((task) => (
                <option key={task.id} value={task.id}>
                  {task.key} · {task.title}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {sourceTask ? (
          <div className="rounded-xl border border-info/20 bg-info/[0.05] px-3.5 py-3 text-xs leading-relaxed text-muted">
            <span className="font-medium text-ink">Linked task:</span> {sourceTask.key} ·{" "}
            {sourceTask.title}{" "}
            <span className="font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">
              {TASK_STATUS_META[sourceTask.status].label}
            </span>
            {relatedTaskId !== sourceTask.id ? (
              <button
                type="button"
                onClick={() => setRelatedTaskId(sourceTask.id)}
                className="ml-2 font-medium text-mint underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              >
                Link it again
              </button>
            ) : null}
          </div>
        ) : null}

        {relatedTaskId && isDeveloperRole(actor.role) ? (
          <p className="text-[11px] leading-relaxed text-faint">
            For{" "}
            <span className="text-muted">
              {getUserName(state, state.tasks.find((task) => task.id === relatedTaskId)?.assigneeId)}
            </span>{" "}
            · Update on the task
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-relaxed text-faint">
            You can keep working on everything else while this is reviewed.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              <Send aria-hidden="true" />
              {prefillApproval ? "Send revised request" : "Send request"}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
