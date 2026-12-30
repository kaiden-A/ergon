"use client";

import { useState } from "react";
import { toast } from "@/lib/toast";
import { CheckCircle2, NotebookPen } from "lucide-react";
import { ReviewOutcomePill } from "@/components/common/Meta";
import { FillForMe } from "@/components/common/FillForMe";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  getActiveSprint,
  getCommitmentsForPlan,
  getCurrentUser,
  getNextWeek,
  getReviewablePlans,
} from "@/lib/domain";
import type { ReviewablePlan } from "@/lib/domain";
import { REVIEW_ROW_NOTE, suggestWeeklyReview } from "@/lib/drafts";
import {
  REVIEW_OUTCOME_META,
  fmtDate,
  fmtDateTime,
  formatDateRange,
  relativeTime,
} from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { ReviewOutcome, Sprint, WeeklyPlan } from "@/lib/types";
import { cn } from "@/lib/utils";

const OUTCOMES: ReviewOutcome[] = ["completed", "partial", "not_completed"];

const OUTCOME_ACTIVE: Record<ReviewOutcome, string> = {
  completed: "border-mint/45 bg-mint/15 text-mint",
  partial: "border-amber/45 bg-amber/15 text-amber",
  not_completed: "border-coral/45 bg-coral/15 text-coral",
};

export function WeeklyReviewDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const sprint = getActiveSprint(state);
  const reviewable = getReviewablePlans(state, user.id, sprint?.id, {
    includeSubmitted: true,
  });
  const current = reviewable[0];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl p-0">
        {current && sprint ? (
          <WeeklyReviewBody
            key={`${current.plan.id}:${current.review?.status ?? "new"}:${current.review?.updatedAt ?? ""}`}
            reviewable={current}
            sprint={sprint}
            onClose={() => onOpenChange(false)}
          />
        ) : (
          <EmptyReview onClose={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EmptyReview({ onClose }: { onClose: () => void }) {
  return (
    <div className="p-5 sm:p-6">
      <DialogHeader
        eyebrow="Weekly reflection"
        title="Nothing to close the loop on yet."
        description="Reflections open after a week ends. Once the first week of this sprint is behind you, your commitments will appear here."
      />
      <div className="mt-6 flex justify-end">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </div>
  );
}

function WeeklyReviewBody({
  reviewable,
  sprint,
  onClose,
}: {
  reviewable: ReviewablePlan;
  sprint: Sprint;
  onClose: () => void;
}) {
  const state = useAppStore();
  const { plan, review } = reviewable;
  const nextWeek = getNextWeek(sprint, plan.weekStart);
  const submitted = review?.status === "submitted";
  const weekLabel =
    reviewable.week?.label ?? `Week of ${fmtDate(plan.weekStart, "d MMM")}`;

  return (
    <div>
      <div className="border-b border-line px-5 pb-5 pt-5 pr-14 sm:px-6 sm:pt-6">
        <DialogHeader
          eyebrow={`Weekly reflection · ${weekLabel}${submitted ? " · Submitted" : ""}`}
          title={submitted ? "Loop closed." : "Close the loop on the week."}
          description={`${formatDateRange(plan.weekStart, plan.weekEnd)} · Three questions, honestly answered. This is for learning, not for scoring you.`}
        />
        {submitted && review?.submittedAt ? (
          <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-mint/25 bg-mint/[0.07] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-mint">
            <CheckCircle2 className="size-3" aria-hidden="true" />
            Submitted {relativeTime(review.submittedAt, state.demoNow)} · {fmtDateTime(review.submittedAt, "d MMM · HH:mm")}
          </p>
        ) : null}
      </div>

      <div className="max-h-[68vh] overflow-y-auto px-5 py-5 sm:px-6">
        {submitted && review ? (
          <ReadOnlyReview review={review} />
        ) : (
          <ReviewForm
            plan={plan}
            review={review}
            nextWeekLabel={nextWeek?.label}
            onClose={onClose}
          />
        )}
      </div>
    </div>
  );
}

function ReadOnlyReview({ review }: { review: NonNullable<ReviewablePlan["review"]> }) {
  const state = useAppStore();
  const plan = state.plans.find((item) => item.id === review.planId);
  const commitments = getCommitmentsForPlan(state, plan?.id);
  const answers: { question: string; answer: string }[] = [
    { question: "What did I accomplish?", answer: review.accomplished },
    { question: "What prevented me from achieving something?", answer: review.prevented },
    { question: "What do I want to improve next week?", answer: review.improve },
  ];
  return (
    <div className="space-y-6">
      <section>
        <p className="eyebrow">How the commitments landed</p>
        <ul className="mt-3 space-y-2">
          {commitments.map((commitment) => {
            const item = review.commitmentReviews.find(
              (entry) => entry.commitmentId === commitment.id,
            );
            if (!item) return null;
            return (
              <li
                key={commitment.id}
                className="rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium leading-snug text-ink">
                      {commitment.title}
                    </p>
                    <p className="mt-0.5 font-mono text-[10px] text-faint">
                      {fmtDate(commitment.scheduledDate, "EEE d MMM")} · {commitment.expectedOutcome}
                    </p>
                  </div>
                  <ReviewOutcomePill outcome={item.outcome} />
                </div>
                {item.note ? (
                  <p className="mt-2 border-t border-line pt-2 text-xs leading-relaxed text-muted">
                    {item.note}
                  </p>
                ) : null}
                {item.carryForward && item.outcome !== "completed" ? (
                  <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.07em] text-violet">
                    Carried into the next week
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-4">
        {answers.map((item) => (
          <div key={item.question}>
            <p className="text-xs font-medium text-ink">{item.question}</p>
            <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3 text-[13px] leading-relaxed text-muted">
              {item.answer}
            </p>
          </div>
        ))}
      </section>
    </div>
  );
}

function ReviewForm({
  plan,
  review,
  nextWeekLabel,
  onClose,
}: {
  plan: WeeklyPlan;
  review: ReviewablePlan["review"];
  nextWeekLabel?: string;
  onClose: () => void;
}) {
  const state = useAppStore();
  const commitments = getCommitmentsForPlan(state, plan.id);
  const [answers, setAnswers] = useState({
    accomplished: review?.accomplished ?? "",
    prevented: review?.prevented ?? "",
    improve: review?.improve ?? "",
  });
  const [rows, setRows] = useState<
    Record<
      string,
      { outcome: ReviewOutcome; note: string; carryForward: boolean }
    >
  >(() =>
    Object.fromEntries(
      commitments.map((commitment) => {
        const existing = review?.commitmentReviews.find(
          (entry) => entry.commitmentId === commitment.id,
        );
        return [
          commitment.id,
          existing
            ? {
                outcome: existing.outcome,
                note: existing.note,
                carryForward: existing.carryForward,
              }
            : {
                outcome:
                  commitment.reviewOutcome ??
                  (commitment.completed ? "completed" : "not_completed"),
                note: commitment.outcomeNote ?? "",
                carryForward: false,
              },
        ];
      }),
    ),
  );
  const [showErrors, setShowErrors] = useState(false);

  const updateRow = (
    commitmentId: string,
    patch: Partial<{ outcome: ReviewOutcome; note: string; carryForward: boolean }>,
  ) => {
    setRows((current) => ({
      ...current,
      [commitmentId]: { ...current[commitmentId], ...patch },
    }));
  };

  const fillDraft = () => {
    const suggestions = suggestWeeklyReview(state, plan.id, nextWeekLabel);
    const rowsToNote = commitments.filter((commitment) => {
      const row = rows[commitment.id];
      return row && row.outcome !== "completed" && !row.note.trim();
    });
    const needsAccomplished = !answers.accomplished.trim();
    const needsPrevented = !answers.prevented.trim();
    const needsImprove = !answers.improve.trim();
    if (
      rowsToNote.length === 0 &&
      !needsAccomplished &&
      !needsPrevented &&
      !needsImprove
    ) {
      toast.message("Everything is already filled.");
      return;
    }
    if (rowsToNote.length > 0) {
      setRows((current) => {
        const next = { ...current };
        for (const commitment of rowsToNote) {
          const row = next[commitment.id];
          if (!row) continue;
          next[commitment.id] = {
            ...row,
            note: REVIEW_ROW_NOTE,
            carryForward: nextWeekLabel ? true : row.carryForward,
          };
        }
        return next;
      });
    }
    if (needsAccomplished || needsPrevented || needsImprove) {
      setAnswers((current) => ({
        accomplished: current.accomplished.trim()
          ? current.accomplished
          : suggestions.accomplished,
        prevented: current.prevented.trim() ? current.prevented : suggestions.prevented,
        improve: current.improve.trim() ? current.improve : suggestions.improve,
      }));
    }
    setShowErrors(false);
    toast.success("Reflection draft filled. Check the outcomes, then save or submit.");
  };

  const validateRows = () => {
    const missing = commitments.some((commitment) => {
      const row = rows[commitment.id];
      if (!row) return true;
      return row.outcome !== "completed" && !row.note.trim();
    });
    if (missing) {
      setShowErrors(true);
      toast.error("Choose an outcome for every commitment, and add a short note for anything unfinished.");
      return false;
    }
    return true;
  };

  const save = async (submit: boolean) => {
    if (!validateRows()) return;
    if (
      submit &&
      (!answers.accomplished.trim() || !answers.prevented.trim() || !answers.improve.trim())
    ) {
      setShowErrors(true);
      toast.error("Answer all three questions before submitting.");
      return;
    }
    const result = await state.saveWeeklyReview(
      {
        planId: plan.id,
        accomplished: answers.accomplished,
        prevented: answers.prevented,
        improve: answers.improve,
        commitmentReviews: commitments.map((commitment) => ({
          commitmentId: commitment.id,
          outcome: rows[commitment.id].outcome,
          note: rows[commitment.id].note,
          carryForward:
            rows[commitment.id].outcome !== "completed" &&
            rows[commitment.id].carryForward,
        })),
      },
      submit,
    );
    if (!result.ok) {
      toast.error(result.message ?? "Could not save the reflection.");
      return;
    }
    toast.success(
      result.message ??
        (submit ? "Reflection submitted." : "Reflection saved as a draft."),
    );
    onClose();
  };

  return (
    <div className="space-y-7">
      <FillForMe
        onFill={fillDraft}
        description="In a hurry? ERGON can draft the reflection and missing notes. Your words stay."
      />
      <section>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-mint">01 · Commitments</p>
            <h3 className="mt-1.5 text-sm font-medium text-ink">
              How did each commitment land?
            </h3>
          </div>
          <span className="hidden text-[11px] leading-relaxed text-faint sm:block">
            Unfinished is fine. Unexplained is what we want to avoid.
          </span>
        </div>

        <ul className="mt-4 space-y-3">
          {commitments.map((commitment) => {
            const row = rows[commitment.id];
            const responsibility = state.responsibilities.find(
              (item) => item.id === commitment.responsibilityId,
            );
            const showNote = row.outcome !== "completed";
            const noteMissing = showNote && !row.note.trim();
            return (
              <li
                key={commitment.id}
                className={cn(
                  "rounded-2xl border p-3.5 transition-colors sm:p-4",
                  showErrors && noteMissing
                    ? "border-coral/35 bg-coral/[0.035]"
                    : "border-line bg-tint/[0.03]",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium leading-snug text-ink">
                      {commitment.title}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted">
                      {fmtDate(commitment.scheduledDate, "EEE d MMM")} · {commitment.expectedOutcome}
                    </p>
                  </div>
                  {responsibility ? (
                    <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-[0.07em] text-faint">
                      {responsibility.title}
                    </span>
                  ) : null}
                </div>

                <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`Outcome for ${commitment.title}`}>
                  {OUTCOMES.map((outcome) => {
                    const active = row.outcome === outcome;
                    return (
                      <button
                        key={outcome}
                        type="button"
                        aria-pressed={active}
                        onClick={() => updateRow(commitment.id, { outcome })}
                        className={cn(
                          "inline-flex h-8 items-center rounded-lg border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
                          active
                            ? OUTCOME_ACTIVE[outcome]
                            : "border-line bg-transparent text-muted hover:border-line-strong hover:text-ink",
                        )}
                      >
                        {REVIEW_OUTCOME_META[outcome].short}
                      </button>
                    );
                  })}
                </div>

                {showNote ? (
                  <div className="mt-3 space-y-2.5">
                    <label
                      htmlFor={`review-note-${commitment.id}`}
                      className="flex items-baseline justify-between gap-3 text-xs font-medium text-ink"
                    >
                      <span>What should the team know?</span>
                      <span className="font-mono text-[9.5px] font-normal uppercase tracking-[0.08em] text-faint">
                        Required
                      </span>
                    </label>
                    <Textarea
                      id={`review-note-${commitment.id}`}
                      value={row.note}
                      onChange={(event) =>
                        updateRow(commitment.id, { note: event.target.value })
                      }
                      placeholder="What got in the way, what changed, or what is carrying forward?"
                      className="min-h-16 text-xs"
                    />
                    {nextWeekLabel ? (
                      <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5">
                        <div>
                          <p className="text-xs font-medium text-ink">
                            Propose carrying this into {nextWeekLabel}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                            It appears in next week&apos;s draft plan. You can reshape it before
                            submitting.
                          </p>
                        </div>
                        <Switch
                          checked={row.carryForward}
                          onCheckedChange={(checked) =>
                            updateRow(commitment.id, { carryForward: checked })
                          }
                          label={`Carry ${commitment.title} into ${nextWeekLabel}`}
                        />
                      </div>
                    ) : (
                      <p className="text-[11px] leading-relaxed text-faint">
                        This is the final week of the sprint. Unfinished work will be visible in
                        the retrospective.
                      </p>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="space-y-4">
        <div>
          <p className="eyebrow text-mint">02 · Reflection</p>
          <h3 className="mt-1.5 text-sm font-medium text-ink">
            Three questions, in your own words.
          </h3>
        </div>

        <AnswerField
          id="review-accomplished"
          question="What did I accomplish?"
          hint="Outcomes, not a list of tickets. What are you glad is done?"
          value={answers.accomplished}
          error={showErrors && !answers.accomplished.trim()}
          onChange={(value) => setAnswers((current) => ({ ...current, accomplished: value }))}
          placeholder="e.g. Shipped the workspace foundation, agreed the directory layout, and wrote the setup guide."
        />
        <AnswerField
          id="review-prevented"
          question="What prevented me from achieving something?"
          hint="Blockers, surprises, unclear decisions, or simply too much in one week."
          value={answers.prevented}
          error={showErrors && !answers.prevented.trim()}
          onChange={(value) => setAnswers((current) => ({ ...current, prevented: value }))}
          placeholder="e.g. The API contract changed late, so I paused UI wiring rather than build against a moving shape."
        />
        <AnswerField
          id="review-improve"
          question="What do I want to improve next week?"
          hint="One change you can actually make. Not a promise to be a different person."
          value={answers.improve}
          error={showErrors && !answers.improve.trim()}
          onChange={(value) => setAnswers((current) => ({ ...current, improve: value }))}
          placeholder="e.g. Agree the API response shape before I start wiring UI to it."
        />
      </section>

      <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button variant="secondary" onClick={() => save(false)}>
            Save draft
          </Button>
          <Button variant="primary" onClick={() => save(true)}>
            <NotebookPen aria-hidden="true" />
            Submit reflection
          </Button>
        </div>
      </div>
    </div>
  );
}

function AnswerField({
  id,
  question,
  hint,
  value,
  error,
  onChange,
  placeholder,
}: {
  id: string;
  question: string;
  hint: string;
  value: string;
  error?: boolean;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border p-3.5 sm:p-4",
        error ? "border-coral/35 bg-coral/[0.035]" : "border-line bg-tint/[0.03]",
      )}
    >
      <label htmlFor={id} className="text-[13px] font-medium text-ink">
        {question}
      </label>
      <p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">{hint}</p>
      <Textarea
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="mt-2.5 min-h-20 text-[13px]"
      />
    </div>
  );
}
