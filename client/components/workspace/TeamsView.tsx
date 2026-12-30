"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  ArrowRight,
  Building2,
  Check,
  Plus,
  Settings2,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { FillForMe } from "@/components/common/FillForMe";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import {
  getActiveTeam,
  getCurrentUser,
  getTeamSprints,
  getTeamUsers,
  getTeamsForUser,
} from "@/lib/domain";
import { suggestTeam } from "@/lib/drafts";
import { can } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { Sprint, Team } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

export function TeamsView() {
  const state = useAppStore();
  const router = useRouter();
  const user = getCurrentUser(state);
  const activeTeam = getActiveTeam(state);
  const teams = getTeamsForUser(state, user.id);
  const canManage = can(user.role, "manage_people");
  const [newTeamOpen, setNewTeamOpen] = useState(false);

  const orderedTeams = [...teams].sort((a, b) => {
    if (a.id === activeTeam?.id) return -1;
    if (b.id === activeTeam?.id) return 1;
    return a.name.localeCompare(b.name);
  });

  const openTeam = (teamId: string, href: string) => {
    state.setActiveTeam(teamId);
    router.push(href);
  };

  return (
    <>
      <PageHeader
        eyebrow={`Workspace · ${user.name}`}
        title="Your teams."
        description="Every team has its own people, sprints, board, plans and approvals. The active team is used everywhere in ERGON."
        actions={
          canManage ? (
            <Button variant="primary" onClick={() => setNewTeamOpen(true)}>
              <Plus aria-hidden="true" />
              New team
            </Button>
          ) : undefined
        }
      />

      {activeTeam ? (
        <GlassPanel as="section"
          className="mb-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          aria-label="Active team"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl border border-mint/25 bg-mint/[0.08] text-mint">
              <Building2 className="size-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                Active team everywhere
              </p>
              <p className="mt-0.5 truncate text-sm font-medium text-ink">
                {activeTeam.name}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openTeam(activeTeam.id, "/board")}
              className={buttonVariants({ variant: "secondary", size: "sm" })}
            >
              Open board
              <ArrowRight aria-hidden="true" />
            </button>
            {canManage ? (
              <button
                type="button"
                onClick={() => openTeam(activeTeam.id, "/settings?tab=team")}
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                <Settings2 aria-hidden="true" />
                Team settings
              </button>
            ) : null}
          </div>
        </GlassPanel>
      ) : null}

      {orderedTeams.length === 0 ? (
        <GlassPanel as="section" className="flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-tint/[0.045] text-muted">
            <Building2 className="size-5" aria-hidden="true" />
          </span>
          <h2 className="serif-accent text-[28px] leading-[1.08] text-ink">
            {canManage ? "Create your first team." : "No team yet."}
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-muted">
            {canManage
              ? "A team holds its own people, sprints and board. Create one, then invite a supervisor and developers to get moving."
              : "A lead developer can add you to a team. Once you belong to one, it will appear here."}
          </p>
          {canManage ? (
            <Button variant="primary" className="mt-5" onClick={() => setNewTeamOpen(true)}>
              <Plus aria-hidden="true" />
              New team
            </Button>
          ) : null}
        </GlassPanel>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {orderedTeams.map((team) => (
            <TeamCard
              key={team.id}
              team={team}
              active={team.id === activeTeam?.id}
              canManage={canManage}
              onOpenBoard={() => openTeam(team.id, "/board")}
              onOpenSettings={() => openTeam(team.id, "/settings?tab=team")}
            />
          ))}
        </div>
      )}

      <Dialog open={newTeamOpen} onOpenChange={setNewTeamOpen}>
        <DialogContent className="max-w-lg">
          <NewTeamForm
            onClose={() => setNewTeamOpen(false)}
            onCreated={() => setNewTeamOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

function TeamCard({
  team,
  active,
  canManage,
  onOpenBoard,
  onOpenSettings,
}: {
  team: Team;
  active: boolean;
  canManage: boolean;
  onOpenBoard: () => void;
  onOpenSettings: () => void;
}) {
  const state = useAppStore();
  const members = getTeamUsers(state, team.id);
  const sprints = getTeamSprints(state, team.id);
  const currentSprint: Sprint | undefined =
    sprints.find((sprint) => sprint.status === "active") ?? sprints[0];
  const sprintTasks = currentSprint
    ? state.tasks.filter((task) => task.sprintId === currentSprint.id)
    : [];
  const doneTasks = sprintTasks.filter((task) => task.status === "done").length;
  const developers = members.filter((member) => member.role === "developer").length;
  const supervisors = members.filter((member) => member.role === "supervisor").length;
  const leads = members.filter((member) => member.role === "lead").length;
  const visibleMembers = members.slice(0, 5);

  return (
    <GlassPanel as="article"
      className={cn(
        "flex flex-col p-5 sm:p-6",
        active && "border-mint/35 ring-1 ring-mint/15",
      )}
      aria-label={`${team.name} team`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className={cn(
              "inline-flex size-10 shrink-0 items-center justify-center rounded-xl border",
              active
                ? "border-mint/25 bg-mint/[0.08] text-mint"
                : "border-line bg-tint/[0.035] text-muted",
            )}
          >
            <Building2 className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="serif-accent truncate text-[24px] leading-[1.1] text-ink">
                {team.name}
              </h2>
              {active ? (
                <Badge tone="mint">
                  <Check className="size-2.5" aria-hidden="true" />
                  Active
                </Badge>
              ) : null}
            </div>
            <p className="mt-1 text-[11px] text-faint">
              {active ? "Active team context" : "Separate board and people"}
            </p>
          </div>
        </div>
      </div>

      <p className="mt-4 min-h-[2.5rem] text-xs leading-relaxed text-muted">
        {team.description || "No description yet."}
      </p>

      <dl className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5">
          <dt className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
            Members
          </dt>
          <dd className="serif-accent mt-1.5 text-[22px] leading-none text-ink">
            {members.length}
          </dd>
          <dd className="mt-1 text-[10px] leading-tight text-faint">
            {developers} dev · {supervisors} sup · {leads} lead
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5">
          <dt className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
            Active sprint
          </dt>
          <dd className="mt-1.5 truncate text-[13px] font-medium leading-tight text-ink">
            {currentSprint ? currentSprint.code : "None"}
          </dd>
          <dd className="mt-1 truncate text-[10px] leading-tight text-faint">
            {currentSprint
              ? currentSprint.name.split(" — ")[0]
              : "No sprint started"}
          </dd>
        </div>
        <div className="rounded-xl border border-line bg-tint/[0.03] px-3 py-2.5">
          <dt className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">
            Board
          </dt>
          <dd className="serif-accent mt-1.5 text-[22px] leading-none text-ink">
            {sprintTasks.length === 0 ? "—" : `${doneTasks}/${sprintTasks.length}`}
          </dd>
          <dd className="mt-1 text-[10px] leading-tight text-faint">
            {sprintTasks.length === 0 ? "No tasks yet" : "Tasks done"}
          </dd>
        </div>
      </dl>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="flex min-w-0 items-center">
          {visibleMembers.length === 0 ? (
            <span className="text-[11px] text-faint">No members yet</span>
          ) : (
            <div className="flex items-center">
              <div className="flex -space-x-2">
                {visibleMembers.map((member) => (
                  <span
                    key={member.id}
                    className="rounded-full ring-2 ring-surface"
                    title={`${member.name} · ${member.role}`}
                  >
                    <Avatar name={member.name} tone={member.avatarTone} size="xs" />
                  </span>
                ))}
              </div>
              {members.length > visibleMembers.length ? (
                <span className="ml-2 text-[11px] text-faint">
                  +{members.length - visibleMembers.length}
                </span>
              ) : null}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {canManage ? (
            <Button variant="ghost" size="sm" onClick={onOpenSettings}>
              <Settings2 aria-hidden="true" />
              Team settings
            </Button>
          ) : null}
          <Button variant={active ? "primary" : "secondary"} size="sm" onClick={onOpenBoard}>
            {active ? "Open board" : "Make active & open board"}
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      </div>

      {canManage && active && currentSprint ? (
        <p className="mt-3 text-[11px] leading-relaxed text-faint">
          Board opened from here is {team.name} · {currentSprint.code}. You can switch teams any
          time from the top bar.
        </p>
      ) : null}
    </GlassPanel>
  );
}

function NewTeamForm({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}) {
  const state = useAppStore();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [error, setError] = useState("");

  const fillDraft = () => {
    const suggestion = suggestTeam(state.teams.map((team) => team.name));
    const needsName = !name.trim();
    const needsDescription = !description.trim();
    if (!needsName && !needsDescription) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsName) setName(suggestion.name);
    if (needsDescription) setDescription(suggestion.description);
    if (error) setError("");
    toast.success("Team draft filled. Edit anything you like.");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await state.createTeam({ name, description });
    if (!result.ok) {
      setError(result.message ?? "Could not create the team.");
      return;
    }
    toast.success(result.message ?? "Team created.");
    onCreated();
  };

  return (
    <>
      <DialogHeader
        eyebrow="Workspace"
        title="Create a team."
        description="Each team has its own people, sprints, board, plans and approvals. The new team becomes active as soon as you create it."
      />
      <form onSubmit={submit} className="mt-5 space-y-4">
        <FillForMe
          onFill={fillDraft}
          description="In a hurry? ERGON can draft a team name and purpose. Your edits stay."
        />
        <Field label="Team name" htmlFor="new-team-name">
          <Input
            id="new-team-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Events Platform Team"
            autoFocus
          />
        </Field>
        <Field label="Description" htmlFor="new-team-description" optional>
          <Textarea
            id="new-team-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this team here to do?"
            className="min-h-24"
          />
        </Field>
        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral"
          >
            {error}
          </p>
        ) : null}
        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] leading-relaxed text-faint">
            You become the team&apos;s lead developer. Invite a supervisor and developers next.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary">
              <Plus aria-hidden="true" />
              Create team
            </Button>
          </div>
        </div>
      </form>
    </>
  );
}
