"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { ArrowLeft, ArrowRight, Check, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FillForMe } from "@/components/common/FillForMe";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Avatar } from "@/components/ui/avatar";
import {
  getActiveSprint,
  getDevelopers,
  getUser,
} from "@/lib/domain";
import { addDaysISO, dateOnly, fmtDate } from "@/lib/format";
import { suggestResponsibility, suggestSprintDetails } from "@/lib/drafts";
import { useAppStore } from "@/lib/store";
import { cn, newId } from "@/lib/utils";

interface ObjectiveDraft {
  id: string;
  title: string;
  description: string;
}

interface AssignmentDraft {
  userId: string;
  enabled: boolean;
  title: string;
  summary: string;
  expectations: string;
}

const STEPS = [
  { index: 1, label: "Destination" },
  { index: 2, label: "Responsibilities" },
  { index: 3, label: "Review" },
];

export function NewSprintDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-1.5rem)] max-w-2xl flex-col overflow-hidden p-0">
        <div className="shrink-0 px-5 pb-4 pt-5 sm:px-6 sm:pt-6">
          <DialogHeader
            eyebrow="New sprint"
            title="Define the destination."
            description="Set the outcomes and assign responsibilities. Leave the how to the people who own the work."
          />
        </div>
        <SprintWizardBody onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SprintWizardBody({ onDone }: { onDone: () => void }) {
  const state = useAppStore();
  const activeSprint = getActiveSprint(state);
  const developers = getDevelopers(state);

  const defaultStart = activeSprint
    ? addDaysISO(activeSprint.endDate, 1)
    : dateOnly(state.demoNow);
  const defaultEnd = addDaysISO(
    defaultStart,
    Math.max(2, state.settings.workspace.defaultSprintDays - 1),
  );

  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [objectives, setObjectives] = useState<ObjectiveDraft[]>([
    { id: "objdraft_1", title: "", description: "" },
  ]);
  const [assignments, setAssignments] = useState<AssignmentDraft[]>(() =>
    developers.map((developer) => ({
      userId: developer.id,
      enabled: true,
      title: "",
      summary: "",
      expectations: "",
    })),
  );
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [step]);

  const enabledAssignments = assignments.filter((item) => item.enabled);
  const activeObjectives = objectives.filter((item) => item.title.trim());

  const updateObjective = (
    id: string,
    patch: Partial<Pick<ObjectiveDraft, "title" | "description">>,
  ) => {
    setObjectives((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
    if (error) setError("");
  };

  const addObjective = () => {
    setObjectives((current) => [
      ...current,
      { id: newId("objdraft"), title: "", description: "" },
    ]);
  };

  const removeObjective = (id: string) => {
    setObjectives((current) =>
      current.length === 1 ? current : current.filter((item) => item.id !== id),
    );
  };

  const updateAssignment = (
    userId: string,
    patch: Partial<Omit<AssignmentDraft, "userId">>,
  ) => {
    setAssignments((current) =>
      current.map((item) => (item.userId === userId ? { ...item, ...patch } : item)),
    );
    if (error) setError("");
  };

  const fillDraft = () => {
    const suggestions = suggestSprintDetails(state, activeSprint);
    const needsName = !name.trim();
    const needsDescription = !description.trim();
    const needsObjectives =
      objectives.some((item) => !item.title.trim()) ||
      objectives.length < suggestions.objectives.length;
    const needsAssignments = assignments.some(
      (item) =>
        item.enabled &&
        Boolean(getUser(state, item.userId)) &&
        (!item.title.trim() || !item.summary.trim() || !item.expectations.trim()),
    );

    if (!needsName && !needsDescription && !needsObjectives && !needsAssignments) {
      toast.message("Everything is already filled.");
      return;
    }

    if (needsName) setName(suggestions.name);
    if (needsDescription) setDescription(suggestions.description);
    if (needsObjectives) {
      setObjectives((current) => {
        const next = current.map((item) => ({ ...item }));
        const used = new Set(
          next
            .filter((item) => item.title.trim())
            .map((item) => item.title.trim().toLowerCase()),
        );
        for (const item of next) {
          if (item.title.trim()) continue;
          const suggestion = suggestions.objectives.find(
            (candidate) => !used.has(candidate.title.toLowerCase()),
          );
          if (!suggestion) break;
          item.title = suggestion.title;
          if (!item.description.trim()) item.description = suggestion.description;
          used.add(suggestion.title.toLowerCase());
        }
        while (next.length < suggestions.objectives.length) {
          const suggestion = suggestions.objectives.find(
            (candidate) => !used.has(candidate.title.toLowerCase()),
          );
          if (!suggestion) break;
          next.push({
            id: newId("objdraft"),
            title: suggestion.title,
            description: suggestion.description,
          });
          used.add(suggestion.title.toLowerCase());
        }
        return next;
      });
    }
    if (needsAssignments) {
      setAssignments((current) =>
        current.map((item, index) => {
          if (!item.enabled) return item;
          const developer = getUser(state, item.userId);
          if (!developer) return item;
          const suggestion = suggestResponsibility(developer, index);
          return {
            ...item,
            title: item.title.trim() ? item.title : suggestion.title,
            summary: item.summary.trim() ? item.summary : suggestion.summary,
            expectations: item.expectations.trim()
              ? item.expectations
              : suggestion.expectations,
          };
        }),
      );
    }
    if (error) setError("");
    toast.success("Draft filled. Edit anything you like, then continue.");
  };

  const goNext = () => {
    if (step === 1) {
      if (name.trim().length < 3) {
        setError("Give this sprint a descriptive name.");
        return;
      }
      if (!startDate || !endDate || endDate < startDate) {
        setError("Choose a valid start and end date.");
        return;
      }
      if (activeObjectives.length === 0) {
        setError("Add at least one outcome-shaped objective.");
        return;
      }
      setError("");
      setStep(2);
      return;
    }
    if (step === 2) {
      if (enabledAssignments.length === 0) {
        setError(
          developers.length === 0
            ? "No developers on the team yet. Create a team and invite a developer from Settings → Team, then come back to create the sprint."
            : "Assign at least one responsibility.",
        );
        return;
      }
      if (enabledAssignments.some((item) => !item.title.trim())) {
        setError("Give every included developer a responsibility title.");
        return;
      }
      setError("");
      setStep(3);
    }
  };

  const submit = async () => {
    const result = await state.createSprint({
      name,
      description,
      startDate,
      endDate,
      objectives: activeObjectives.map((item) => ({
        title: item.title,
        description: item.description,
      })),
      assignments: enabledAssignments.map((item) => ({
        userId: item.userId,
        title: item.title,
        summary: item.summary,
        expectations: item.expectations,
      })),
    });
    if (!result.ok) {
      setError(result.message ?? "The sprint could not be created.");
      return;
    }
    toast.success(result.message ?? "Sprint created.");
    if (activeSprint) {
      toast.message(`${activeSprint.code} is now read-only in the sprint filter.`, {
        description: "Its tasks and history stay available under the sprint selector.",
      });
    }
    onDone();
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Step indicator */}
      <div className="flex shrink-0 items-center gap-2 border-y border-line px-5 py-3 sm:px-6">
        {STEPS.map((item, index) => {
          const active = item.index === step;
          const complete = item.index < step;
          return (
            <div key={item.index} className="flex min-w-0 flex-1 items-center gap-2">
              <span
                className={cn(
                  "inline-flex size-6 shrink-0 items-center justify-center rounded-full border font-mono text-[10px]",
                  active
                    ? "border-mint/50 bg-mint text-accent-contrast"
                    : complete
                      ? "border-mint/25 bg-mint/10 text-mint"
                      : "border-line bg-tint/[0.03] text-faint",
                )}
              >
                {complete ? <Check className="size-3" aria-hidden="true" /> : item.index}
              </span>
              <span
                className={cn(
                  "truncate text-xs font-medium",
                  active ? "text-ink" : complete ? "text-muted" : "text-faint",
                )}
              >
                {item.label}
              </span>
              {index < STEPS.length - 1 ? (
                <span className="hidden h-px flex-1 bg-line sm:block" aria-hidden="true" />
              ) : null}
            </div>
          );
        })}
      </div>

      <FillForMe
        onFill={fillDraft}
        description="In a hurry? ERGON can draft the empty boxes. Anything you typed stays."
        className="mx-5 mt-3.5 shrink-0 sm:mx-6"
      />

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6"
      >
        {step === 1 ? (
          <div className="space-y-4">
            <Field label="Sprint name" htmlFor="sprint-name">
              <Input
                id="sprint-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (error) setError("");
                }}
                placeholder="e.g. Sprint 01 — First release"
                autoFocus
              />
            </Field>
            <Field
              label="Description"
              htmlFor="sprint-description"
              hint="A sentence or two about what this sprint is for. Written for the team, not for a status report."
              optional
            >
              <Textarea
                id="sprint-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What should be meaningfully better at the end of these two weeks?"
                className="min-h-20"
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Start date" htmlFor="sprint-start">
                <Input
                  id="sprint-start"
                  type="date"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    if (error) setError("");
                  }}
                />
              </Field>
              <Field label="End date" htmlFor="sprint-end">
                <Input
                  id="sprint-end"
                  type="date"
                  value={endDate}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    if (error) setError("");
                  }}
                />
              </Field>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-ink">Objectives</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-faint">
                    Outcomes, not tasks. What should be true when the sprint ends?
                  </p>
                </div>
                <Button variant="subtle" size="sm" onClick={addObjective}>
                  <Plus aria-hidden="true" />
                  Add objective
                </Button>
              </div>
              {objectives.map((objective, index) => (
                <div
                  key={objective.id}
                  className="rounded-xl border border-line bg-tint/[0.03] p-3"
                >
                  <div className="flex items-start gap-2">
                    <span className="mt-2 inline-flex size-5 shrink-0 items-center justify-center rounded-full border border-line font-mono text-[9px] text-faint">
                      {index + 1}
                    </span>
                    <div className="min-w-0 flex-1 space-y-2">
                      <label htmlFor={`objective-title-${objective.id}`} className="sr-only">
                        Objective {index + 1}
                      </label>
                      <Input
                        id={`objective-title-${objective.id}`}
                        value={objective.title}
                        onChange={(event) =>
                          updateObjective(objective.id, { title: event.target.value })
                        }
                        placeholder="e.g. Members can browse the executive council directory"
                        className="h-8 text-xs"
                      />
                      <label htmlFor={`objective-desc-${objective.id}`} className="sr-only">
                        Objective {index + 1} detail
                      </label>
                      <Input
                        id={`objective-desc-${objective.id}`}
                        value={objective.description}
                        onChange={(event) =>
                          updateObjective(objective.id, { description: event.target.value })
                        }
                        placeholder="Optional: what does good look like?"
                        className="h-8 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeObjective(objective.id)}
                      disabled={objectives.length === 1}
                      aria-label={`Remove objective ${index + 1}`}
                      className="mt-1 rounded-lg p-1.5 text-faint transition-colors hover:bg-coral/10 hover:text-coral focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 disabled:pointer-events-none disabled:opacity-30"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-3.5">
            <div className="rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
              <p className="text-xs leading-relaxed text-muted">
                Assign a domain of accountability — not a task list. A responsibility is what
                someone owns the outcome of; their weekly plan is how they choose to get there.
              </p>
            </div>
            {developers.length === 0 ? (
              <div className="rounded-xl border border-amber/25 bg-amber/[0.06] px-3.5 py-3">
                <p className="text-xs font-medium text-ink">No developers on the team yet</p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  A sprint needs at least one developer to own a responsibility. Create a team
                  and invite a developer from Settings → Team, then come back here.
                </p>
              </div>
            ) : null}
            {assignments.map((assignment) => {
              const developer = getUser(state, assignment.userId);
              if (!developer) return null;
              return (
                <div
                  key={assignment.userId}
                  className={cn(
                    "rounded-2xl border p-3.5 transition-colors",
                    assignment.enabled
                      ? "border-line bg-tint/[0.035]"
                      : "border-line bg-transparent opacity-60",
                  )}
                >
                  <div className="flex items-center gap-3">
                    <Avatar
                      name={developer.name}
                      tone={developer.avatarTone}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink">
                        {developer.name}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-faint">
                        {developer.title}
                      </p>
                    </div>
                    <Switch
                      checked={assignment.enabled}
                      onCheckedChange={(checked) =>
                        updateAssignment(assignment.userId, { enabled: checked })
                      }
                      label={`Include ${developer.name} in this sprint`}
                    />
                  </div>
                  {assignment.enabled ? (
                    <div className="mt-3 space-y-2.5 border-t border-line pt-3">
                      <Field label="Responsibility" htmlFor={`resp-title-${assignment.userId}`}>
                        <Input
                          id={`resp-title-${assignment.userId}`}
                          value={assignment.title}
                          onChange={(event) =>
                            updateAssignment(assignment.userId, { title: event.target.value })
                          }
                          placeholder="e.g. Frontend development"
                          className="h-8 text-xs"
                        />
                      </Field>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        <Field
                          label="Summary"
                          htmlFor={`resp-summary-${assignment.userId}`}
                          optional
                        >
                          <Input
                            id={`resp-summary-${assignment.userId}`}
                            value={assignment.summary}
                            onChange={(event) =>
                              updateAssignment(assignment.userId, { summary: event.target.value })
                            }
                            placeholder="What do they own?"
                            className="h-8 text-xs"
                          />
                        </Field>
                        <Field
                          label="What good looks like"
                          htmlFor={`resp-expectations-${assignment.userId}`}
                          optional
                        >
                          <Input
                            id={`resp-expectations-${assignment.userId}`}
                            value={assignment.expectations}
                            onChange={(event) =>
                              updateAssignment(assignment.userId, {
                                expectations: event.target.value,
                              })
                            }
                            placeholder="Expected outcomes"
                            className="h-8 text-xs"
                          />
                        </Field>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div className="rounded-2xl border border-line bg-tint/[0.035] p-4">
              <p className="eyebrow text-mint">Destination</p>
              <h3 className="serif-accent mt-2 text-[26px] leading-[1.1] text-ink">
                {name.trim()}
              </h3>
              <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
                {fmtDate(startDate, "EEE d MMM yyyy")} → {fmtDate(endDate, "EEE d MMM yyyy")}
              </p>
              {description.trim() ? (
                <p className="mt-3 text-[13px] leading-relaxed text-muted">{description}</p>
              ) : null}
              <div className="mt-4 border-t border-line pt-3.5">
                <p className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-faint">
                  Objectives
                </p>
                <ul className="mt-2 space-y-1.5">
                  {activeObjectives.map((objective) => (
                    <li key={objective.id} className="flex items-start gap-2 text-[13px] text-ink">
                      <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-mint" aria-hidden="true" />
                      {objective.title}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-tint/[0.035] p-4">
              <p className="eyebrow">Responsibilities</p>
              <ul className="mt-3 space-y-2">
                {enabledAssignments.map((assignment) => {
                  const developer = getUser(state, assignment.userId);
                  if (!developer) return null;
                  return (
                    <li key={assignment.userId} className="flex items-start gap-3">
                      <Avatar name={developer.name} tone={developer.avatarTone} size="sm" />
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-ink">
                          {developer.name}{" "}
                          <span className="font-normal text-muted">· {assignment.title}</span>
                        </p>
                        {assignment.summary.trim() ? (
                          <p className="mt-0.5 text-xs leading-relaxed text-muted">
                            {assignment.summary}
                          </p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex items-start gap-2.5 rounded-xl border border-amber/20 bg-amber/[0.05] px-3.5 py-3 text-xs leading-relaxed text-muted">
              <span className="mt-0.5 inline-flex size-4 shrink-0 items-center justify-center rounded-full border border-amber/40 font-mono text-[9px] text-amber">
                !
              </span>
              <p>
                {activeSprint ? (
                  <>
                    Creating this sprint makes{" "}
                    <span className="text-ink">{activeSprint.code}</span> read-only and opens the
                    new one. Its tasks and history stay under the sprint selector, and assigned
                    developers get a notification.
                  </>
                ) : (
                  "Creating this sprint opens it immediately. Assigned developers get a notification and can start shaping their weekly plans."
                )}
              </p>
            </div>
          </div>
        ) : null}

        {error ? (
          <p role="alert" className="mt-4 text-xs text-coral">
            {error}
          </p>
        ) : null}
      </div>

      <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-line bg-surface px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex items-center gap-2">
          {step > 1 ? (
            <Button
              variant="ghost"
              onClick={() => {
                setError("");
                setStep((current) => current - 1);
              }}
            >
              <ArrowLeft aria-hidden="true" />
              Back
            </Button>
          ) : (
            <Button variant="ghost" onClick={onDone}>
              Cancel
            </Button>
          )}
        </div>
        <div className="flex items-center justify-end gap-2">
          <span className="hidden font-mono text-[10px] text-faint sm:inline">
            Step {step} of {STEPS.length}
          </span>
          {step < 3 ? (
            <Button variant="primary" onClick={goNext}>
              Continue
              <ArrowRight aria-hidden="true" />
            </Button>
          ) : (
            <Button variant="primary" onClick={submit}>
              Create sprint
              <ArrowRight aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
