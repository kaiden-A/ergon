"use client";

import { useState } from "react";
import Link from "next/link";
import { toast } from "@/lib/toast";
import {
  CalendarDays,
  CheckCircle2,
  CircleDot,
  Clock,
  Mail,
  Milestone,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { FillForMe } from "@/components/common/FillForMe";
import { PageHeader } from "@/components/common/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Switch } from "@/components/ui/switch";
import {
  getActiveTeam,
  getCurrentUser,
  getTimelineEmails,
  getTimelinePhaseStatus,
  getTimelinePhases,
} from "@/lib/domain";
import { suggestTimelinePhase, type TimelinePhaseDraft } from "@/lib/drafts";
import {
  addDaysISO,
  dateOnly,
  dayDiff,
  fmtDate,
  fmtDateTime,
} from "@/lib/format";
import { can } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { TimelineEmail, TimelinePhase } from "@/lib/types";
import { clamp, cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

const PHASE_STATUS: Record<
  ReturnType<typeof getTimelinePhaseStatus>,
  { label: string; tone: "mint" | "violet" | "neutral"; dot: string }
> = {
  past: { label: "Completed", tone: "neutral", dot: "bg-faint" },
  current: { label: "Now", tone: "mint", dot: "bg-mint" },
  upcoming: { label: "Upcoming", tone: "violet", dot: "bg-violet" },
};

function phaseProgress(phase: TimelinePhase, today: string): number {
  const total = dayDiff(phase.endDate, phase.startDate) + 1;
  if (total <= 0) return 100;
  const elapsed = dayDiff(today, phase.startDate) + 1;
  return clamp(Math.round((elapsed / total) * 100));
}

export function TimelineView() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const activeTeam = getActiveTeam(state);
  const teamId = activeTeam?.id;
  const phases = getTimelinePhases(state, teamId);
  const emails = getTimelineEmails(state, teamId);
  const canManage = can(user.role, "manage_timeline");
  const today = dateOnly(state.demoNow);
  const [dialog, setDialog] = useState<{ open: boolean; phaseId: string | null }>({
    open: false,
    phaseId: null,
  });

  const currentPhase = phases.find(
    (phase) => getTimelinePhaseStatus(phase, today) === "current",
  );
  const nextPhase = phases.find(
    (phase) => getTimelinePhaseStatus(phase, today) === "upcoming",
  );
  const highlightedPhase = phases.find((phase) => phase.highlighted);
  const timelineStart = phases.reduce(
    (earliest, phase) => (phase.startDate < earliest ? phase.startDate : earliest),
    phases[0]?.startDate ?? today,
  );
  const timelineEnd = phases.reduce(
    (latest, phase) => (phase.endDate > latest ? phase.endDate : latest),
    phases[0]?.endDate ?? today,
  );
  const totalDays = Math.max(1, dayDiff(timelineEnd, timelineStart) + 1);
  const elapsedDays = clamp(
    dayDiff(today, timelineStart) + 1,
    0,
    totalDays,
  );
  const timelinePercent = Math.round((elapsedDays / totalDays) * 100);

  const openNew = () => setDialog({ open: true, phaseId: null });
  const openEdit = (phaseId: string) => setDialog({ open: true, phaseId });
  const dialogPhase = dialog.phaseId
    ? phases.find((phase) => phase.id === dialog.phaseId)
    : undefined;

  const toggleHighlight = async (phase: TimelinePhase) => {
    const result = await state.updateTimelinePhase(phase.id, {
      highlighted: !phase.highlighted,
    });
    if (!result.ok) {
      toast.error(result.message ?? "Could not update the highlight.");
      return;
    }
    toast.success(
      phase.highlighted
        ? `Highlight removed from “${phase.title}”.`
        : `“${phase.title}” is now highlighted for everyone.`,
    );
  };

  const sendEmail = async (phase: TimelinePhase) => {
    const result = await state.sendTimelinePhaseEmail(phase.id);
    if (!result.ok) {
      toast.error(result.message ?? "Could not send the phase email.");
      return;
    }
    toast.success(result.message ?? "Phase email logged.");
  };

  if (!activeTeam) {
    return (
      <>
        <PageHeader
          eyebrow="Timeline"
          title="Where are we now?"
          description="A shared six-month roadmap for the team."
        />
        <GlassPanel className="">
          <EmptyState
            icon={Milestone}
            title="Create a team first"
            description="A timeline belongs to a team. Create or select a team in Workspace, then shape its six-month roadmap here."
            action={
              <Link href="/workspace" className={buttonVariants({ variant: "primary", size: "sm" })}>
                Open Workspace
              </Link>
            }
          />
        </GlassPanel>
      </>
    );
  }

  return (
    <>
      <PageHeader
        eyebrow={`${activeTeam.name} · Shared roadmap`}
        title="Timeline"
        description="A simple six-month view of where the team is going and which phase we are in now. Shaped by the lead developer and supervisor; visible to everyone."
        actions={
          canManage ? (
            <Button variant="primary" onClick={openNew}>
              <Plus aria-hidden="true" />
              Add phase
            </Button>
          ) : undefined
        }
      />

      {phases.length === 0 ? (
        <>
          <GlassPanel className="">
            <EmptyState
              icon={Milestone}
              title="No timeline yet"
              description={
                canManage
                  ? "Set three or four phases for the next six months. Everyone on the team will see the same roadmap and where the team is right now."
                  : "Your lead developer or supervisor has not shaped the roadmap yet. It will appear here for everyone once the first phases are added."
              }
              action={
                canManage ? (
                  <Button variant="primary" size="sm" onClick={openNew}>
                    <Plus aria-hidden="true" />
                    Add first phase
                  </Button>
                ) : undefined
              }
            />
          </GlassPanel>
          <TimelineEmailIntro className="mt-4" />
        </>
      ) : (
        <>
          <section
            className="grid gap-4 lg:grid-cols-2"
            aria-label="Where the team is now"
          >
            <GlassPanel as="article" className="relative overflow-hidden p-5 sm:p-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-20 size-48 rounded-full bg-mint/[0.07] blur-3xl"
              />
              <div className="relative">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="eyebrow flex items-center gap-1.5 text-mint">
                    <CircleDot className="size-3" aria-hidden="true" />
                    Where we are now
                  </p>
                  <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
                    {fmtDate(today, "EEE d MMM yyyy")}
                  </span>
                </div>
                {currentPhase ? (
                  <>
                    <h2 className="serif-accent mt-3 text-[28px] leading-[1.08] text-ink sm:text-[32px]">
                      {currentPhase.title}
                    </h2>
                    <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.07em] text-mint">
                      In progress · {fmtDate(currentPhase.startDate, "d MMM")} –{" "}
                      {fmtDate(currentPhase.endDate, "d MMM yyyy")}
                    </p>
                    {currentPhase.description ? (
                      <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-muted">
                        {currentPhase.description}
                      </p>
                    ) : null}
                    <div className="mt-4 flex items-center gap-3">
                      <Progress
                        value={phaseProgress(currentPhase, today)}
                        tone="mint"
                        className="flex-1"
                        label={`${currentPhase.title} progress`}
                      />
                      <span className="w-9 text-right font-mono text-[11px] tabular-nums text-muted">
                        {phaseProgress(currentPhase, today)}%
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="serif-accent mt-3 text-[28px] leading-[1.08] text-ink sm:text-[32px]">
                      Between phases
                    </h2>
                    <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-muted">
                      {nextPhase
                        ? `No phase is active today. Next up: ${nextPhase.title}, starting ${fmtDate(nextPhase.startDate, "d MMM yyyy")}.`
                        : "No phase covers today. Adjust the dates or add the next phase to keep the team oriented."}
                    </p>
                  </>
                )}
                <div className="mt-5 border-t border-line pt-3.5">
                  <div className="flex items-center justify-between gap-3 font-mono text-[9.5px] uppercase tracking-[0.07em] text-faint">
                    <span>{fmtDate(timelineStart, "MMM yyyy")}</span>
                    <span>{timelinePercent}% of roadmap</span>
                    <span>{fmtDate(timelineEnd, "MMM yyyy")}</span>
                  </div>
                  <div className="relative mt-2 pb-4">
                    <Progress
                      value={timelinePercent}
                      tone="mint"
                      size="sm"
                      label="Timeline progress"
                    />
                    <span
                      className="absolute top-2.5 -translate-x-1/2 whitespace-nowrap font-mono text-[9px] uppercase tracking-[0.08em] text-mint"
                      style={{ left: `${clamp(timelinePercent, 6, 94)}%` }}
                    >
                      Today
                    </span>
                  </div>
                </div>
              </div>
            </GlassPanel>

            {highlightedPhase ? (
              <GlassPanel as="article" className="relative overflow-hidden p-5 sm:p-6">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-16 -top-20 size-48 rounded-full bg-amber/[0.07] blur-3xl"
                />
                <div className="relative">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="eyebrow flex items-center gap-1.5 text-amber">
                      <Star className="size-3 fill-current" aria-hidden="true" />
                      Highlighted focus
                    </p>
                    <Badge tone="amber">Pinned by the team</Badge>
                  </div>
                  <h2 className="serif-accent mt-3 text-[28px] leading-[1.08] text-ink sm:text-[32px]">
                    {highlightedPhase.title}
                  </h2>
                  <p className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.07em] text-faint">
                    {fmtDate(highlightedPhase.startDate, "d MMM")} –{" "}
                    {fmtDate(highlightedPhase.endDate, "d MMM yyyy")} ·{" "}
                    {PHASE_STATUS[getTimelinePhaseStatus(highlightedPhase, today)].label}
                  </p>
                  <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-muted">
                    {highlightedPhase.description || "No description for this phase yet."}
                  </p>
                  <p className="mt-4 text-[11px] leading-relaxed text-faint">
                    The highlighted phase is the team&apos;s current focus callout. The lead
                    developer or supervisor can move it at any time.
                  </p>
                </div>
              </GlassPanel>
            ) : (
              <GlassPanel as="article" className="flex flex-col justify-between p-5 sm:p-6">
                <div>
                  <p className="eyebrow flex items-center gap-1.5 text-amber">
                    <Star className="size-3" aria-hidden="true" />
                    Highlighted focus
                  </p>
                  <h2 className="serif-accent mt-3 text-[26px] leading-[1.1] text-ink">
                    No phase highlighted yet.
                  </h2>
                  <p className="mt-3 max-w-md text-[13px] leading-relaxed text-muted">
                    {canManage
                      ? "Star a phase below to pin it here for everyone. Use it for the outcome the whole team should keep in view."
                      : "A lead developer or supervisor can pin one phase here so everyone sees the same focus."}
                  </p>
                </div>
                <p className="mt-4 text-[11px] leading-relaxed text-faint">
                  Highlighting is a focus signal, not a status change.
                </p>
              </GlassPanel>
            )}
          </section>

          <section className="mt-7" aria-labelledby="phase-list-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="eyebrow text-mint">Six-month roadmap</p>
                <h2 id="phase-list-title" className="serif-accent mt-1 text-[26px] leading-none text-ink">
                  Phases
                </h2>
              </div>
              <p className="font-mono text-[10px] text-faint">
                {phases.length} phase{phases.length === 1 ? "" : "s"} ·{" "}
                {fmtDate(timelineStart, "d MMM yyyy")} – {fmtDate(timelineEnd, "d MMM yyyy")}
              </p>
            </div>

            <ol className="relative ml-3 mt-5 space-y-4 border-l border-line pl-6 sm:ml-4 sm:pl-8">
              {phases.map((phase) => {
                const status = getTimelinePhaseStatus(phase, today);
                const meta = PHASE_STATUS[status];
                const percent = phaseProgress(phase, today);
                return (
                  <li key={phase.id} className="relative">
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -left-[31px] top-6 inline-flex size-3 items-center justify-center rounded-full ring-4 ring-canvas sm:-left-[39px]",
                        meta.dot,
                        status === "upcoming" && "bg-violet",
                      )}
                    />
                    <GlassPanel
                      as="article"
                      radius={20}
                      className={cn(
                        "p-4 sm:p-5",
                        phase.highlighted
                          ? "outline outline-1 -outline-offset-1 outline-amber/35"
                          : status === "current" &&
                              "outline outline-1 -outline-offset-1 outline-mint/30",
                      )}
                      aria-label={`${phase.title} phase`}
                    >
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge tone={meta.tone}>{meta.label}</Badge>
                            {phase.highlighted ? (
                              <Badge tone="amber">
                                <Star className="size-2.5 fill-current" aria-hidden="true" />
                                Highlighted
                              </Badge>
                            ) : null}
                            {phase.notifyOnStart ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
                                <Mail className="size-3" aria-hidden="true" />
                                Phase email on start
                              </span>
                            ) : null}
                            {phase.highlighted ? (
                              <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-amber">
                                Highlighted focus
                              </span>
                            ) : null}
                          </div>
                          <h3 className="serif-accent mt-2.5 text-[24px] leading-[1.1] text-ink">
                            {phase.title}
                          </h3>
                          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.07em] text-faint">
                            {fmtDate(phase.startDate, "EEE d MMM yyyy")} →{" "}
                            {fmtDate(phase.endDate, "EEE d MMM yyyy")}
                          </p>
                          {phase.description ? (
                            <p className="mt-2.5 max-w-2xl text-[13px] leading-relaxed text-muted">
                              {phase.description}
                            </p>
                          ) : null}
                          {status === "current" ? (
                            <div className="mt-4 flex max-w-md items-center gap-3">
                              <Progress
                                value={percent}
                                tone="mint"
                                size="sm"
                                className="flex-1"
                                label={`${phase.title} progress`}
                              />
                              <span className="w-9 text-right font-mono text-[10px] tabular-nums text-muted">
                                {percent}%
                              </span>
                            </div>
                          ) : status === "past" ? (
                            <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.07em] text-faint">
                              <CheckCircle2 className="size-3" aria-hidden="true" />
                              Closed {fmtDate(phase.endDate, "d MMM yyyy")}
                            </p>
                          ) : (
                            <p className="mt-3 inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.07em] text-violet">
                              <Clock className="size-3" aria-hidden="true" />
                              Starts in{" "}
                              {Math.max(0, dayDiff(phase.startDate, today))} day
                              {Math.abs(dayDiff(phase.startDate, today)) === 1 ? "" : "s"}
                            </p>
                          )}
                        </div>

                        {canManage ? (
                          <div className="flex shrink-0 flex-wrap items-center gap-1.5 lg:flex-col lg:items-stretch">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => toggleHighlight(phase)}
                              aria-pressed={phase.highlighted}
                              title={
                                phase.highlighted
                                  ? "Remove the highlight from this phase"
                                  : "Highlight this phase for everyone"
                              }
                            >
                              <Star
                                className={cn(
                                  "size-3.5",
                                  phase.highlighted && "fill-current text-amber",
                                )}
                                aria-hidden="true"
                              />
                              {phase.highlighted ? "Highlighted" : "Highlight"}
                            </Button>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => sendEmail(phase)}
                              title="Log a phase email and notify the team in-app"
                            >
                              <Mail aria-hidden="true" />
                              Email phase
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => openEdit(phase.id)}>
                              <Pencil aria-hidden="true" />
                              Edit
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    </GlassPanel>
                  </li>
                );
              })}
            </ol>
          </section>

          <section className="mt-8 grid gap-4 xl:grid-cols-12" aria-labelledby="timeline-emails-title">
            <div className="xl:col-span-5">
              <GlassPanel className="h-full p-5 sm:p-6">
                <p className="eyebrow flex items-center gap-1.5 text-mint">
                  <Mail className="size-3.5" aria-hidden="true" />
                  Phase email reminders
                </p>
                <h2 id="timeline-emails-title" className="serif-accent mt-2 text-[26px] leading-[1.1] text-ink">
                  One reminder for every new phase.
                </h2>
                <p className="mt-3 text-xs leading-relaxed text-muted">
                  When a phase starts, everyone on the team should know where we are now. A
                  phase created as the current phase with email reminders on sends its update
                  automatically. Any phase can also be sent with <span className="font-medium text-ink">Email phase</span>.
                </p>
                <p className="mt-3 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3 text-[11.5px] leading-relaxed text-faint">
                  Every send is recorded here with its recipients. Teammates receive an email
                  (when the workspace has a sending domain configured) and an in-app notification.
                </p>
              </GlassPanel>
            </div>
            <div className="xl:col-span-7">
              <GlassPanel className="h-full p-5 sm:p-6">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="eyebrow">Sent log</p>
                    <h2 className="mt-1 text-sm font-medium text-ink">Recent phase emails</h2>
                  </div>
                  <span className="font-mono text-[10px] text-faint">
                    {emails.length} sent
                  </span>
                </div>
                {emails.length === 0 ? (
                  <p className="mt-4 rounded-xl border border-dashed border-line px-3.5 py-5 text-xs leading-relaxed text-muted">
                    No phase emails yet. Add a phase that starts today, or press{" "}
                    <span className="font-medium text-ink">Email phase</span> on any phase.
                  </p>
                ) : (
                  <ul className="mt-4 divide-y divide-line">
                    {emails.slice(0, 6).map((email) => (
                      <TimelineEmailRow key={email.id} email={email} />
                    ))}
                  </ul>
                )}
              </GlassPanel>
            </div>
          </section>
        </>
      )}

      <Dialog
        open={dialog.open}
        onOpenChange={(open) => setDialog((current) => ({ ...current, open }))}
      >
        <DialogContent className="max-w-xl">
          <PhaseForm
            key={`${dialog.phaseId ?? "new"}:${dialog.open ? "open" : "closed"}`}
            phase={dialogPhase}
            onClose={() => setDialog((current) => ({ ...current, open: false }))}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function TimelineEmailIntro({ className }: { className?: string }) {
  return (
    <GlassPanel className={cn("p-4 sm:p-5", className)}>
      <p className="eyebrow flex items-center gap-1.5 text-mint">
        <Mail className="size-3.5" aria-hidden="true" />
        Phase email reminders
      </p>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        Once the roadmap exists, every new phase can email the team to remind everyone where we
        are now. Each send is recorded in the sent log and delivered as an in-app notification.
      </p>
    </GlassPanel>
  );
}

function TimelineEmailRow({ email }: { email: TimelineEmail }) {
  const state = useAppStore();
  const sender = state.users.find((user) => user.id === email.sentBy);
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium leading-snug text-ink">{email.subject}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">{email.body}</p>
          <p className="mt-1.5 font-mono text-[9.5px] uppercase tracking-[0.07em] text-faint">
            {fmtDateTime(email.sentAt, "d MMM · HH:mm")} · {sender?.name ?? "Team"} ·{" "}
            {email.recipientIds.length} recipient{email.recipientIds.length === 1 ? "" : "s"}
          </p>
        </div>
        <Badge tone="mint" className="shrink-0">
          Sent
        </Badge>
      </div>
    </li>
  );
}

function PhaseForm({
  phase,
  onClose,
}: {
  phase?: TimelinePhase;
  onClose: () => void;
}) {
  const state = useAppStore();
  const activeTeam = getActiveTeam(state);
  const teamId = activeTeam?.id;
  const today = dateOnly(state.demoNow);
  const existing = getTimelinePhases(state, teamId);
  const latestEnd = existing
    .filter((item) => item.id !== phase?.id)
    .map((item) => item.endDate)
    .sort()
    .at(-1);
  const defaultStart = phase?.startDate ?? (latestEnd ? addDaysISO(latestEnd, 1) : today);
  const defaultEnd = phase?.endDate ?? addDaysISO(defaultStart, 55);

  const [title, setTitle] = useState(phase?.title ?? "");
  const [description, setDescription] = useState(phase?.description ?? "");
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [highlighted, setHighlighted] = useState(phase?.highlighted ?? false);
  const [notifyOnStart, setNotifyOnStart] = useState(phase?.notifyOnStart ?? true);
  const [error, setError] = useState("");

  const fillDraft = () => {
    const suggestion: TimelinePhaseDraft = suggestTimelinePhase(state, teamId);
    const needsTitle = !title.trim();
    const needsDescription = !description.trim();
    if (!needsTitle && !needsDescription) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsTitle) setTitle(suggestion.title);
    if (needsDescription) setDescription(suggestion.description);
    if (error) setError("");
    toast.success("Phase draft filled. Edit anything you like.");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (title.trim().length < 3) {
      setError("Give this phase a descriptive title.");
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setError("Choose a valid start and end date.");
      return;
    }
    const payload = {
      title,
      description,
      startDate,
      endDate,
      highlighted,
      notifyOnStart,
    };
    const result = phase
      ? await state.updateTimelinePhase(phase.id, payload)
      : await state.createTimelinePhase(payload);
    if (!result.ok) {
      setError(result.message ?? "Could not save the phase.");
      return;
    }
    toast.success(result.message ?? (phase ? "Phase updated." : "Phase added."));
    onClose();
  };

  const remove = async () => {
    if (!phase) return;
    const result = await state.deleteTimelinePhase(phase.id);
    if (!result.ok) {
      setError(result.message ?? "Could not remove the phase.");
      return;
    }
    toast.success(result.message ?? "Phase removed.");
    onClose();
  };

  const isCurrent = startDate <= today && endDate >= today;

  return (
    <>
      <DialogHeader
        eyebrow={phase ? "Edit timeline phase" : "New timeline phase"}
        title={phase ? "Reshape this phase." : "Add a phase to the roadmap."}
        description="Use a clear outcome and honest dates. The whole team will see this timeline."
      />
      <form onSubmit={submit} className="mt-5 space-y-4">
        <FillForMe
          onFill={fillDraft}
          description="In a hurry? ERGON can draft the next roadmap phase for you. Your edits stay."
        />
        <Field label="Phase title" htmlFor="phase-title">
          <Input
            id="phase-title"
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Phase 1 · Foundation"
            autoFocus
          />
        </Field>
        <Field label="What happens in this phase?" htmlFor="phase-description" optional>
          <Textarea
            id="phase-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="The outcome, scope, or focus for this stretch of time."
            className="min-h-20"
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Start date" htmlFor="phase-start">
            <Input
              id="phase-start"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </Field>
          <Field label="End date" htmlFor="phase-end">
            <Input
              id="phase-end"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
              min={startDate}
            />
          </Field>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
            <div>
              <p className="text-xs font-medium text-ink">Highlight this phase for everyone</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                Pins one phase to the highlighted focus card at the top of the timeline.
              </p>
            </div>
            <Switch
              checked={highlighted}
              onCheckedChange={setHighlighted}
              label="Highlight this phase for everyone"
            />
          </div>
          <div className="flex items-start justify-between gap-4 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
            <div>
              <p className="text-xs font-medium text-ink">Email the team when this phase starts</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                {isCurrent
                  ? phase
                    ? "This phase covers today. If it has not been emailed yet, saving sends its reminder."
                    : "This phase starts today or earlier, so saving will email the team now."
                  : "For future phases, you can send the phase email from the timeline when it begins."}{" "}
                Teammates receive an email and an in-app notification; each send is recorded in the sent log.
              </p>
            </div>
            <Switch
              checked={notifyOnStart}
              onCheckedChange={setNotifyOnStart}
              label="Email the team when this phase starts"
            />
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          {phase ? (
            <Button type="button" variant="ghost" size="sm" className="self-start text-coral hover:bg-coral/10 hover:text-coral" onClick={remove}>
              <Trash2 aria-hidden="true" />
              Remove phase
            </Button>
          ) : (
            <span className="hidden sm:block" />
          )}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              <CalendarDays aria-hidden="true" />
              {phase ? "Save phase" : "Add phase"}
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
