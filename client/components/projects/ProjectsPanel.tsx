"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "@/lib/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GlassPanel } from "@/components/glass/glass-panel";
import { NewProjectForm } from "@/components/projects/ProjectSwitcher";
import {
  getActiveProject,
  getActiveTeam,
  getCurrentUser,
  getProjectsForTeam,
} from "@/lib/domain";
import { can } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import type { Project } from "@/lib/types";

/**
 * Projects of the active team (Settings -> Team). Each project owns its own
 * sprints and board. Leads can rename, remove and create projects here.
 */
export function ProjectsPanel() {
  const state = useAppStore();
  const router = useRouter();
  const actor = getCurrentUser(state);
  const team = getActiveTeam(state);
  const projects = team ? getProjectsForTeam(state, team.id) : [];
  const activeProject = getActiveProject(state);
  const canManage = can(actor.role, "manage_sprints");
  const [newOpen, setNewOpen] = useState(false);
  if (!team) return null;

  return (
    <>
      <GlassPanel as="section" className="p-5 sm:p-6 xl:col-span-12" aria-labelledby="projects-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-mint">Projects</p>
            <h2 id="projects-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
              One board per project
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              Each project has its own sprints, board and planning. Switch the active project on
              the Board; tasks, plans and approvals follow that project&apos;s sprints.
            </p>
          </div>
          {canManage ? (
            <Button variant="primary" size="sm" onClick={() => setNewOpen(true)}>
              <Plus aria-hidden="true" />
              New project
            </Button>
          ) : null}
        </div>

        <ul className="mt-5 divide-y divide-line">
          {projects.map((project) => (
            <ProjectRow
              key={project.id}
              project={project}
              canManage={canManage}
              isActive={activeProject?.id === project.id}
              sprintCount={state.sprints.filter((sprint) => sprint.projectId === project.id).length}
              onOpen={() => {
                state.setActiveProject(project.id);
                router.push("/board");
              }}
            />
          ))}
        </ul>
      </GlassPanel>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-md">
          <NewProjectForm onClose={() => setNewOpen(false)} onCreated={() => setNewOpen(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function ProjectRow({
  project,
  canManage,
  isActive,
  sprintCount,
  onOpen,
}: {
  project: Project;
  canManage: boolean;
  isActive: boolean;
  sprintCount: number;
  onOpen: () => void;
}) {
  const state = useAppStore();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description);
  const [error, setError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const dirty = name.trim() !== project.name || description.trim() !== project.description;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const result = await state.updateProject(project.id, { name, description });
    if (!result.ok) {
      setError(result.message ?? "Could not save the project.");
      return;
    }
    toast.success("Project updated.");
    setError("");
  };

  const remove = async () => {
    const result = await state.deleteProject(project.id);
    if (!result.ok) {
      setError(result.message ?? "Could not remove the project.");
      setConfirming(false);
      return;
    }
    toast.success(result.message ?? "Project removed.");
  };

  const sprintWord = sprintCount === 1 ? "sprint" : "sprints";

  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <form onSubmit={save} className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={`project-name-${project.id}`} className="sr-only">
              Project name for {project.name}
            </label>
            <Input
              id={`project-name-${project.id}`}
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError("");
              }}
              disabled={!canManage}
              className="h-8 w-full max-w-xs text-xs"
            />
            {isActive ? <Badge tone="mint">Active board</Badge> : null}
            <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
              {sprintCount} {sprintWord}
            </span>
          </div>
          <label htmlFor={`project-description-${project.id}`} className="sr-only">
            Project description for {project.name}
          </label>
          <Input
            id={`project-description-${project.id}`}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            disabled={!canManage}
            placeholder="Description (optional)"
            className="h-8 w-full max-w-xl text-xs"
          />
          {error ? (
            <p role="alert" className="text-xs text-coral">
              {error}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" size="sm" onClick={onOpen}>
            {isActive ? "Open board" : "Use this board"}
          </Button>
          {canManage ? (
            <>
              <Button type="submit" variant="primary" size="sm" disabled={!dirty}>
                Save
              </Button>
              {confirming ? (
                <>
                  <span className="text-[11px] leading-snug text-coral">
                    Remove project{sprintCount > 0 ? ` and its ${sprintCount} ${sprintWord}` : ""}?
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="text-coral"
                    onClick={() => void remove()}
                  >
                    Remove
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirming(true)}
                  aria-label={`Remove project ${project.name}`}
                >
                  <Trash2 aria-hidden="true" />
                  Remove
                </Button>
              )}
            </>
          ) : null}
        </div>
      </form>
    </li>
  );
}
