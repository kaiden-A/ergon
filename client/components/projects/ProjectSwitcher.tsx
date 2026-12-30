"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import {
  getActiveProject,
  getActiveTeam,
  getCurrentUser,
  getProjectsForTeam,
} from "@/lib/domain";
import { can } from "@/lib/permissions";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

/**
 * Switches the active project of the active team and lets a lead developer
 * create a new project. Each project has its own sprints and board.
 */
export function ProjectSwitcher({
  className,
  onChanged,
}: {
  className?: string;
  onChanged?: () => void;
}) {
  const state = useAppStore();
  const actor = getCurrentUser(state);
  const activeTeam = getActiveTeam(state);
  const activeProject = getActiveProject(state);
  const projects = activeTeam ? getProjectsForTeam(state, activeTeam.id) : [];
  const canManage = can(actor.role, "manage_sprints");
  const [open, setOpen] = useState(false);

  return (
    <div className={cn("flex min-w-0 items-center gap-1.5", className)}>
      <label htmlFor="project-switcher" className="sr-only">
        Project
      </label>
      <Select
        id="project-switcher"
        value={activeProject?.id ?? ""}
        onChange={(event) => {
          state.setActiveProject(event.target.value);
          onChanged?.();
        }}
        className="h-8 w-[150px] text-xs"
        disabled={projects.length === 0}
      >
        {projects.length === 0 ? <option value="">No project</option> : null}
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </Select>
      {canManage ? (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="h-8 shrink-0 px-2.5 text-xs"
          onClick={() => setOpen(true)}
          title="Create a project in this team"
        >
          <Plus aria-hidden="true" />
          Project
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <NewProjectForm
            onClose={() => setOpen(false)}
            onCreated={() => {
              setOpen(false);
              onChanged?.();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function NewProjectForm({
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
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    const result = await state.createProject({ name, description });
    setBusy(false);
    if (!result.ok) {
      setError(result.message ?? "Could not create the project.");
      return;
    }
    toast.success(result.message ?? "Project created.");
    onCreated();
  };

  return (
    <>
      <DialogHeader
        eyebrow="New project"
        title="A fresh board for one stream of work."
        description="Each project has its own sprints, board, tasks and planning. Everyone on the team can see it."
      />
      <form onSubmit={submit} className="mt-5 space-y-4">
        <Field label="Project name" htmlFor="project-name">
          <Input
            id="project-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError("");
            }}
            placeholder="e.g. Mobile App"
            autoFocus
          />
        </Field>
        <Field label="Description" htmlFor="project-description" optional>
          <Textarea
            id="project-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this project here to deliver?"
            className="min-h-20"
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
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy}>
            <Plus aria-hidden="true" />
            Create project
          </Button>
        </div>
      </form>
    </>
  );
}
