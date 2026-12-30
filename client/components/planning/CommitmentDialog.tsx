"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FillForMe } from "@/components/common/FillForMe";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import type { SprintWeek } from "@/lib/domain";
import { getCurrentUser, getResponsibilitiesForUser } from "@/lib/domain";
import { suggestCommitment } from "@/lib/drafts";
import {
  PRIORITY_META,
  eachDay,
  fmtDate,
  formatDateRange,
} from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { Commitment, Priority } from "@/lib/types";

export function CommitmentDialog({
  open,
  onOpenChange,
  commitment,
  defaultDate,
  week,
  sprintId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  commitment?: Commitment;
  defaultDate: string;
  week: SprintWeek;
  sprintId: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <CommitmentForm
          key={commitment?.id ?? `new:${defaultDate}`}
          commitment={commitment}
          defaultDate={defaultDate}
          week={week}
          sprintId={sprintId}
          onClose={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function CommitmentForm({
  commitment,
  defaultDate,
  week,
  sprintId,
  onClose,
}: {
  commitment?: Commitment;
  defaultDate: string;
  week: SprintWeek;
  sprintId: string;
  onClose: () => void;
}) {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const responsibilities = getResponsibilitiesForUser(state, user.id, sprintId);
  const days = eachDay(week.weekStart, week.weekEnd);
  const initialDate = days.includes(commitment?.scheduledDate ?? "")
    ? (commitment?.scheduledDate as string)
    : days.includes(defaultDate)
      ? defaultDate
      : week.weekStart;

  const [title, setTitle] = useState(commitment?.title ?? "");
  const [expectedOutcome, setExpectedOutcome] = useState(commitment?.expectedOutcome ?? "");
  const [description, setDescription] = useState(commitment?.description ?? "");
  const [priority, setPriority] = useState<Priority>(commitment?.priority ?? "medium");
  const [effortHours, setEffortHours] = useState(
    commitment?.effortHours !== undefined ? String(commitment.effortHours) : "",
  );
  const [responsibilityId, setResponsibilityId] = useState(commitment?.responsibilityId ?? "");
  const [scheduledDate, setScheduledDate] = useState(initialDate);
  const [error, setError] = useState("");

  const fillDraft = () => {
    const suggestion = suggestCommitment(state, user.id, sprintId);
    const needsTitle = !title.trim();
    const needsOutcome = !expectedOutcome.trim();
    const needsDescription = !description.trim();
    const needsEffort = !effortHours.trim();
    const needsResponsibility =
      !responsibilityId && Boolean(suggestion.responsibilityId);
    if (
      !needsTitle &&
      !needsOutcome &&
      !needsDescription &&
      !needsEffort &&
      !needsResponsibility
    ) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsTitle) setTitle(suggestion.title);
    if (needsOutcome) setExpectedOutcome(suggestion.expectedOutcome);
    if (needsDescription) setDescription(suggestion.description);
    if (needsEffort) setEffortHours(suggestion.effortHours);
    if (needsResponsibility) setResponsibilityId(suggestion.responsibilityId);
    if (error) setError("");
    toast.success("Commitment draft filled. Edit anything you like.");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError("Give the commitment a short, clear title.");
      return;
    }
    if (!expectedOutcome.trim()) {
      setError("Describe what 'done' looks like. That is the part your reviewer checks.");
      return;
    }
    if (!days.includes(scheduledDate)) {
      setError("Choose a day inside this week.");
      return;
    }
    let effort: number | undefined;
    if (effortHours.trim()) {
      effort = Number(effortHours);
      if (!Number.isFinite(effort) || effort <= 0 || effort > 40) {
        setError("Estimated effort should be between 0.5 and 40 hours, or left empty.");
        return;
      }
    }
    if (commitment) {
      const result = await state.updateCommitment(commitment.id, {
        title,
        expectedOutcome,
        description,
        priority,
        effortHours: effort ?? null,
        responsibilityId: responsibilityId || null,
        scheduledDate,
      });
      if (!result.ok) {
        setError(result.message ?? "Could not update the commitment.");
        return;
      }
      toast.success("Commitment updated.");
      onClose();
      return;
    }
    const result = await state.addCommitment({
      sprintId,
      weekStart: week.weekStart,
      weekEnd: week.weekEnd,
      title,
      expectedOutcome,
      description,
      priority,
      effortHours: effort,
      responsibilityId: responsibilityId || undefined,
      scheduledDate,
    });
    if (!result.ok) {
      setError(result.message ?? "Could not add the commitment.");
      return;
    }
    toast.success("Commitment added. Add another, or submit the plan when it feels whole.");
    onClose();
  };

  return (
    <>
      <DialogHeader
        eyebrow={commitment ? `Edit commitment · ${fmtDate(scheduledDate, "EEE d MMM")}` : `New commitment · ${week.label}`}
        title={commitment ? "Reshape the commitment." : "What will you finish?"}
        description={`${formatDateRange(week.weekStart, week.weekEnd)} · Write the outcome you can recognise when it is done — not a list of activities.`}
      />

      <form onSubmit={submit} className="mt-5 space-y-4">
        <FillForMe onFill={fillDraft} />
        <Field label="Commitment" htmlFor="commitment-title">
          <Input
            id="commitment-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Connect search and filters"
            autoFocus
          />
        </Field>

        <Field
          label="Expected outcome"
          htmlFor="commitment-outcome"
          hint="How will you and your reviewer know this is done? One concrete sentence is enough."
        >
          <Textarea
            id="commitment-outcome"
            value={expectedOutcome}
            onChange={(event) => {
              setExpectedOutcome(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Search by name and filter by portfolio return correct results."
            className="min-h-20"
          />
        </Field>

        <Field label="Notes for yourself or your reviewer" htmlFor="commitment-description" optional>
          <Textarea
            id="commitment-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Context, constraints, or a first approach — if useful."
            className="min-h-16"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Day" htmlFor="commitment-date">
            <Select
              id="commitment-date"
              value={scheduledDate}
              onChange={(event) => setScheduledDate(event.target.value)}
            >
              {days.map((day) => (
                <option key={day} value={day}>
                  {fmtDate(day, "EEEE d MMM")}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority" htmlFor="commitment-priority">
            <Select
              id="commitment-priority"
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
          <Field label="Estimated effort" htmlFor="commitment-effort" optional>
            <div className="relative">
              <Input
                id="commitment-effort"
                type="number"
                min={0.5}
                max={40}
                step={0.5}
                inputMode="decimal"
                value={effortHours}
                onChange={(event) => setEffortHours(event.target.value)}
                placeholder="e.g. 3"
                className="pr-12"
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] text-faint">
                hours
              </span>
            </div>
          </Field>
          <Field label="Responsibility" htmlFor="commitment-responsibility" optional>
            <Select
              id="commitment-responsibility"
              value={responsibilityId}
              onChange={(event) => setResponsibilityId(event.target.value)}
            >
              <option value="">Not linked</option>
              {responsibilities.map((responsibility) => (
                <option key={responsibility.id} value={responsibility.id}>
                  {responsibility.title}
                  {responsibility.origin === "self_initiated" ? " · self-initiated" : ""}
                </option>
              ))}
            </Select>
          </Field>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            {commitment ? (
              <>
                <Check aria-hidden="true" />
                Save commitment
              </>
            ) : (
              <>
                <Plus aria-hidden="true" />
                Add commitment
              </>
            )}
          </Button>
        </div>
      </form>
    </>
  );
}
