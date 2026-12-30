"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import {
  BellRing,
  Briefcase,
  CalendarDays,
  Check,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  UserPlus,
  UserRound,
  Users,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { PageHeader } from "@/components/common/PageHeader";
import { FillForMe } from "@/components/common/FillForMe";
import { InstallActionButton, InstallGuide } from "@/components/pwa/InstallGuide";
import { BrandMark } from "@/components/shell/Brand";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
} from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import {
  LEVEL_THRESHOLDS,
  LEVEL_TITLES,
  getActiveSprint,
  getActiveTeam,
  getCurrentUser,
  getLeadDevelopers,
  getSupervisors,
  getTeamUsers,
} from "@/lib/domain";
import { suggestInvite, suggestTeam } from "@/lib/drafts";
import {
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
} from "@/lib/format";
import { PERMISSION_MATRIX, can } from "@/lib/permissions";
import { usePwa } from "@/lib/pwa";
import { useAppStore } from "@/lib/store";
import type { Role, XpRule } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

type SettingsTab =
  | "profile"
  | "notifications"
  | "app"
  | "team"
  | "sprints"
  | "gamification"
  | "roles";

interface TabConfig {
  value: SettingsTab;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  leadOnly?: boolean;
}

const ALL_TABS: TabConfig[] = [
  { value: "profile", label: "Profile", shortLabel: "Profile", icon: UserRound },
  { value: "notifications", label: "Notifications", shortLabel: "Notifications", icon: BellRing },
  { value: "app", label: "App & install", shortLabel: "App", icon: Smartphone },
  { value: "team", label: "Team", shortLabel: "Team", icon: Users, leadOnly: true },
  { value: "sprints", label: "Sprint defaults", shortLabel: "Sprints", icon: CalendarDays, leadOnly: true },
  { value: "gamification", label: "Gamification", shortLabel: "XP rules", icon: Zap, leadOnly: true },
  { value: "roles", label: "Roles & permissions", shortLabel: "Roles", icon: ShieldCheck, leadOnly: true },
];

const DAY_OPTIONS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
  "First day of sprint",
  "Final two days of sprint",
];

const TIMEZONES = [
  "Asia/Kuala_Lumpur",
  "Asia/Singapore",
  "Asia/Jakarta",
  "Asia/Bangkok",
  "UTC",
];

const ROLE_TONE: Record<Role, "mint" | "info" | "violet"> = {
  supervisor: "mint",
  developer: "info",
  lead: "violet",
};

const ROLE_ICON: Record<Role, LucideIcon> = {
  supervisor: ShieldCheck,
  developer: SlidersHorizontal,
  lead: Briefcase,
};

const ROLE_ORDER: Role[] = ["lead", "supervisor", "developer"];

export function SettingsView() {
  const state = useAppStore();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const user = getCurrentUser(state);
  const activeTeam = getActiveTeam(state);
  const isLead = user.role === "lead";

  const visibleTabs = ALL_TABS.filter((tab) => !tab.leadOnly || isLead);
  const tabParam = searchParams.get("tab");
  const requestedTab = ALL_TABS.find((tab) => tab.value === tabParam)?.value ?? "profile";
  const requestedConfig = ALL_TABS.find((tab) => tab.value === requestedTab);
  const denied = Boolean(requestedConfig?.leadOnly && !isLead);
  const activeTab: SettingsTab = denied
    ? "profile"
    : requestedTab;

  const setTab = (tab: SettingsTab) => {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "profile") params.delete("tab");
    else params.set("tab", tab);
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  };

  const description =
    user.role === "lead"
      ? "Team, schedules, sprint defaults, rules, and the app."
      : "Your profile, notifications, and the app.";

  return (
    <>
      <PageHeader
        eyebrow={activeTeam ? `Settings · ${activeTeam.name}` : "Settings"}
        title="Settings"
        description={description}
      />

      <div className="no-scrollbar -mx-1 overflow-x-auto px-1 pb-1">
        <Segmented
          ariaLabel="Settings sections"
          value={activeTab}
          onChange={(next) => setTab(next)}
          options={visibleTabs.map((tab) => ({
            value: tab.value,
            label: tab.label,
            icon: <tab.icon className="size-3.5" aria-hidden="true" />,
          }))}
        />
      </div>

      {denied ? (
        <GlassPanel className="mt-4 flex flex-col items-center px-6 py-14 text-center">
          <span className="mb-4 inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-tint/[0.045] text-muted">
            <Lock className="size-5" aria-hidden="true" />
          </span>
          <p className="eyebrow text-mint">Lead developer only</p>
          <h2 className="serif-accent mt-2 text-[30px] leading-[1.08] text-ink">
            That setting belongs to a lead developer.
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
            You&apos;re viewing ERGON as {user.name} ({ROLE_LABELS[user.role]}). Your profile and
            notification preferences are available here. Switch persona in the top bar to a
            lead developer to change these settings.
          </p>
          <Button variant="primary" className="mt-5" onClick={() => setTab("profile")}>
            Back to profile
          </Button>
        </GlassPanel>
      ) : null}

      {!denied && activeTab === "profile" ? <ProfileTab key={user.id} /> : null}
      {!denied && activeTab === "notifications" ? (
        <NotificationsTab key={user.id} />
      ) : null}
      {!denied && activeTab === "app" ? <AppTab /> : null}
      {!denied && activeTab === "team" && isLead ? (
        <TeamTab key={state.activeTeamId ?? "no-team"} />
      ) : null}
      {!denied && activeTab === "sprints" && isLead ? (
        <SprintsTab key={state.activeTeamId ?? "no-team"} />
      ) : null}
      {!denied && activeTab === "gamification" && isLead ? <GamificationTab /> : null}
      {!denied && activeTab === "roles" && isLead ? <RolesTab /> : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

function ProfileTab() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const activeTeam = getActiveTeam(state);
  const [name, setName] = useState(user.name);
  const [title, setTitle] = useState(user.title);
  const [error, setError] = useState("");
  const dirty = name.trim() !== user.name || title.trim() !== user.title;

  const save = (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError("Your profile needs a name.");
      return;
    }
    const result = state.updateProfile({ name, title });
    if (!result.ok) {
      setError(result.message ?? "Could not save your profile.");
      return;
    }
    toast.success("Profile updated.");
    setError("");
  };

  return (
    <GlassPanel as="section" className="mt-4 max-w-2xl p-4 sm:p-5" aria-labelledby="profile-settings-title">
      <div className="flex items-center gap-3.5">
        <Avatar name={user.name} tone={user.avatarTone} size="lg" />
        <div className="min-w-0">
          <h2 id="profile-settings-title" className="text-sm font-medium text-ink">
            Profile
          </h2>
          <p className="mt-0.5 truncate text-xs text-muted">
            {ROLE_LABELS[user.role]} · {activeTeam?.name ?? "No team selected"}
          </p>
        </div>
      </div>

      <form onSubmit={save} className="mt-5 space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="profile-name">
            <Input
              id="profile-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError("");
              }}
              autoComplete="name"
            />
          </Field>
          <Field label="Role / title" htmlFor="profile-title">
            <Input
              id="profile-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Frontend Developer"
            />
          </Field>
          <Field label="Email" htmlFor="profile-email" hint="Managed by your lead developer.">
            <Input id="profile-email" value={user.email} readOnly disabled />
          </Field>
          <Field label="Access" htmlFor="profile-role" hint="Your role decides what you can open.">
            <Input id="profile-role" value={ROLE_LABELS[user.role]} readOnly disabled />
          </Field>
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral">
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-faint">
            {dirty ? "Unsaved changes." : "Saved."}
          </p>
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={!dirty}
              onClick={() => {
                setName(user.name);
                setTitle(user.title);
                setError("");
              }}
            >
              Discard
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!dirty}>
              Save profile
            </Button>
          </div>
        </div>
      </form>

      <p className="mt-4 border-t border-line pt-3.5 text-xs leading-relaxed text-muted">
        {ROLE_DESCRIPTIONS[user.role]}
      </p>
      <Link
        href={`/team/${user.id}`}
        className="mt-2 inline-flex rounded-md text-xs font-medium text-muted transition-colors hover:text-mint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
      >
        Open team profile
      </Link>
    </GlassPanel>
  );
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

function NotificationsTab() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  const isLead = can(user.role, "manage_settings");
  const prefs = user.notificationPrefs;

  const setPref = (patch: { inApp?: boolean; emailDigest?: boolean }) => {
    state.updateNotificationPrefs(patch);
    toast.success("Notification preferences saved.");
  };

  return (
    <div className="mt-4 space-y-4">
      <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="notif-prefs-title">
        <p className="eyebrow text-mint">For you</p>
        <h2 id="notif-prefs-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
          Notification preferences
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
          ERGON should interrupt you when something needs you — not narrate every move. These
          preferences apply to new notifications; your existing inbox stays as it is.
        </p>

        <div className="mt-5 divide-y divide-line rounded-2xl border border-line">
          <div className="flex items-start justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-ink">In-app notifications</p>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted">
                Plans waiting for review, approval decisions, blockers on your work, and direct
                mentions. Shown in the bell menu.
              </p>
            </div>
            <Switch
              checked={prefs.inApp}
              onCheckedChange={(checked) => setPref({ inApp: checked })}
              label="In-app notifications"
            />
          </div>
          <div className="flex items-start justify-between gap-4 p-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-[13px] font-medium text-ink">
                Email digest
                <span className="rounded-full border border-line bg-tint/[0.045] px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-faint">
                  Preview
                </span>
              </p>
              <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted">
                A short summary of what needs you. Email delivery is not connected in this mockup,
                but the preference is saved so the contract is clear.
              </p>
            </div>
            <Switch
              checked={prefs.emailDigest}
              onCheckedChange={(checked) => setPref({ emailDigest: checked })}
              label="Email digest"
            />
          </div>
        </div>
      </GlassPanel>

      <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="notif-schedule-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-mint">
              {isLead ? "Workspace schedule" : "Workspace schedule · read only"}
            </p>
            <h2 id="notif-schedule-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
              Reminders that keep the rhythm
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              {isLead
                ? "Turn a reminder on or off, or move the day and time. Changes are saved immediately and apply to future scheduled reminders. In this mockup the schedule is configuration — it does not run background jobs."
                : "These reminders are configured by a lead developer. Developers receive the planning, reflection, and sprint reminders that are switched on."}
            </p>
          </div>
          {isLead ? (
            <Badge tone="mint">Editable</Badge>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-tint/[0.03] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
              <Lock className="size-3" aria-hidden="true" />
              Lead developer
            </span>
          )}
        </div>

        <div className="mt-5 divide-y divide-line rounded-2xl border border-line">
          {state.settings.notificationRules.map((rule) => (
            <div
              key={rule.id}
              className={cn(
                "flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between",
                !rule.enabled && "opacity-60",
              )}
            >
              <div className="min-w-0 lg:max-w-md">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-medium leading-snug text-ink">{rule.label}</p>
                  <span className="rounded-full border border-line bg-tint/[0.03] px-1.5 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.07em] text-faint">
                    {rule.audience}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted">{rule.description}</p>
              </div>

              {isLead ? (
                <div className="flex flex-wrap items-center gap-2.5">
                  <label htmlFor={`notif-day-${rule.id}`} className="sr-only">
                    Day for {rule.label}
                  </label>
                  <Select
                    id={`notif-day-${rule.id}`}
                    value={rule.day}
                    onChange={(event) => {
                      const result = state.updateNotificationRule(rule.id, {
                        day: event.target.value,
                      });
                      if (!result.ok) toast.error(result.message ?? "Could not update the reminder.");
                    }}
                    className="h-8 w-[168px] text-xs"
                  >
                    {[...new Set([rule.day, ...DAY_OPTIONS])].map((day) => (
                      <option key={day} value={day}>
                        {day}
                      </option>
                    ))}
                  </Select>
                  <label htmlFor={`notif-time-${rule.id}`} className="sr-only">
                    Time for {rule.label}
                  </label>
                  <Input
                    id={`notif-time-${rule.id}`}
                    type="time"
                    value={rule.time}
                    onChange={(event) => {
                      if (!event.target.value) return;
                      const result = state.updateNotificationRule(rule.id, {
                        time: event.target.value,
                      });
                      if (!result.ok) toast.error(result.message ?? "Could not update the reminder.");
                    }}
                    className="h-8 w-[108px] font-mono text-xs"
                  />
                  <span className="ml-0.5 inline-flex items-center gap-2">
                    <Switch
                      checked={rule.enabled}
                      onCheckedChange={(checked) => {
                        const result = state.updateNotificationRule(rule.id, { enabled: checked });
                        if (!result.ok) toast.error(result.message ?? "Could not update the reminder.");
                      }}
                      label={`${rule.enabled ? "Disable" : "Enable"} ${rule.label}`}
                    />
                    <span className="w-12 font-mono text-[9px] uppercase tracking-[0.06em] text-faint">
                      {rule.enabled ? "On" : "Off"}
                    </span>
                  </span>
                </div>
              ) : (
                <div className="flex items-center gap-2.5 font-mono text-[10px] text-muted">
                  <span className="rounded-lg border border-line bg-tint/[0.03] px-2.5 py-1.5">
                    {rule.day}
                  </span>
                  <span className="rounded-lg border border-line bg-tint/[0.03] px-2.5 py-1.5">
                    {rule.time}
                  </span>
                  <span
                    className={cn(
                      "rounded-full border px-2 py-1 font-mono text-[9px] uppercase tracking-[0.07em]",
                      rule.enabled
                        ? "border-mint/25 bg-mint/10 text-mint"
                        : "border-line bg-tint/[0.03] text-faint",
                    )}
                  >
                    {rule.enabled ? "On" : "Off"}
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        <p className="mt-4 text-[11px] leading-relaxed text-faint">
          Event notifications — submitted plans, approval decisions, blockers, and reviews — are
          triggered by the event itself and are not governed by these schedule rows.
        </p>
      </GlassPanel>
    </div>
  );
}

// ---------------------------------------------------------------------------
// App & install
// ---------------------------------------------------------------------------

function AppTab() {
  const pwa = usePwa();
  const installed = pwa.standalone || pwa.installed;
  const canInstall = pwa.canInstall && !installed;

  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-12">
      <GlassPanel
        as="section"
        className="p-5 sm:p-6 xl:col-span-7"
        aria-labelledby="app-install-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <BrandMark size={44} />
            <div className="min-w-0">
              <p className="eyebrow text-mint">ERGON app</p>
              <h2
                id="app-install-title"
                className="mt-1 text-[15px] font-medium leading-snug text-ink"
              >
                Install ERGON on this device
              </h2>
            </div>
          </div>
          <Badge tone={installed || canInstall ? "mint" : "neutral"}>
            {installed
              ? "Installed"
              : canInstall
                ? "Ready to install"
                : "Available in your browser"}
          </Badge>
        </div>

        <p className="mt-4 max-w-2xl text-xs leading-relaxed text-muted">
          ERGON installs straight from your browser — no app store and no separate download. Add it
          to your home screen, dock, or taskbar and it opens in its own full-screen window like a
          native app.
        </p>

        {installed ? (
          <div className="mt-5 rounded-2xl border border-mint/20 bg-mint/[0.05] p-4">
            <InstallGuide showEyebrow={false} />
          </div>
        ) : canInstall ? (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-line bg-tint/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-medium text-ink">
                Your browser is ready to install ERGON.
              </p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
                It will ask you to confirm. No store account is needed.
              </p>
            </div>
            <InstallActionButton size="md" className="shrink-0" />
          </div>
        ) : (
          <div className="mt-5 rounded-2xl border border-line bg-tint/[0.03] p-4">
            <InstallGuide />
          </div>
        )}

        <ul className="mt-5 grid gap-2.5 border-t border-line pt-4 sm:grid-cols-3">
          {[
            { title: "Own window", body: "Launches without tabs or the address bar." },
            { title: "Offline ready", body: "Opens your workspace without a connection." },
            { title: "On-device data", body: "Your workspace stays in this browser's storage." },
          ].map((item) => (
            <li key={item.title} className="flex items-start gap-2">
              <Check className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
              <span>
                <span className="block text-xs font-medium text-ink">{item.title}</span>
                <span className="mt-0.5 block text-[11.5px] leading-relaxed text-muted">
                  {item.body}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </GlassPanel>

      <aside className="space-y-4 xl:col-span-5">
        <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="app-status-title">
          <p className="eyebrow text-mint">On this device</p>
          <h2
            id="app-status-title"
            className="mt-1.5 text-[15px] font-medium leading-snug text-ink"
          >
            App status
          </h2>
          <dl className="mt-4 divide-y divide-line rounded-2xl border border-line">
            <AppStatusRow
              label="Installation"
              value={installed ? "Installed app" : "Browser tab"}
              tone={installed ? "mint" : "neutral"}
            />
            <AppStatusRow
              label="App shell"
              value={pwa.serviceWorkerReady ? "Cached" : "Preparing…"}
              tone={pwa.serviceWorkerReady ? "mint" : "neutral"}
            />
            <AppStatusRow
              label="Offline use"
              value={pwa.offlineReady ? "Ready" : "Preparing…"}
              tone={pwa.offlineReady ? "mint" : "neutral"}
            />
            <AppStatusRow label="Workspace data" value="Saved on this device" tone="mint" />
          </dl>
          <p className="mt-3 text-[11px] leading-relaxed text-faint">
            {pwa.offlineReady
              ? "The app shell is stored on this device. If you go offline, ERGON still opens and your saved workspace remains editable."
              : "ERGON is caching the app shell in the background. Offline use switches on as soon as that finishes — usually within a few seconds."}
          </p>
        </GlassPanel>

        <GlassPanel as="section" className="p-5">
          <p className="eyebrow text-mint">Good to know</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Installing only adds an app icon and its own window — your data does not move. This
            mockup stores the workspace in this browser&apos;s local storage, so a different browser
            or device starts with its own copy. To remove the app, uninstall it from your home
            screen or browser settings.
          </p>
        </GlassPanel>
      </aside>
    </div>
  );
}

function AppStatusRow({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "mint" | "neutral";
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <dt className="text-xs text-muted">{label}</dt>
      <dd>
        <Badge tone={tone} size="sm">
          {value}
        </Badge>
      </dd>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Team (lead developer)
// ---------------------------------------------------------------------------

function TeamTab() {
  const state = useAppStore();
  const activeTeam = getActiveTeam(state);
  const hasTeam = Boolean(activeTeam);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [name, setName] = useState(activeTeam?.name ?? "");
  const [description, setDescription] = useState(activeTeam?.description ?? "");
  const [teamError, setTeamError] = useState("");
  const dirtyTeam = hasTeam
    ? name.trim() !== (activeTeam?.name ?? "") ||
      description.trim() !== (activeTeam?.description ?? "")
    : Boolean(name.trim() || description.trim());
  const teamUsers = getTeamUsers(state);
  const developers = teamUsers.filter((member) => member.role === "developer");
  const supervisors = getSupervisors(state);
  const leadDevelopers = getLeadDevelopers(state);

  const fillTeamDraft = () => {
    const suggestion = suggestTeam(state.teams.map((team) => team.name));
    const needsName = !name.trim();
    const needsDescription = !description.trim();
    if (!needsName && !needsDescription) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsName) setName(suggestion.name);
    if (needsDescription) setDescription(suggestion.description);
    if (teamError) setTeamError("");
    toast.success("Team draft filled. Edit anything you like.");
  };

  const saveTeam = (event: React.FormEvent) => {
    event.preventDefault();
    const result = hasTeam
      ? state.updateTeam({ name, description })
      : state.createTeam({ name, description });
    if (!result.ok) {
      setTeamError(result.message ?? "Could not save the team.");
      return;
    }
    toast.success(
      result.message ??
        (hasTeam
          ? "Team profile saved."
          : "Team created. Invite a supervisor and developers next."),
    );
    setTeamError("");
  };

  const changeRole = (userId: string, role: Role) => {
    const result = state.updateMemberRole(userId, role);
    if (!result.ok) {
      toast.error(result.message ?? "Could not change the role.");
      return;
    }
    if (result.message) toast.success(result.message);
  };

  if (!hasTeam) {
    return (
      <div className="mt-4 max-w-2xl">
        <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="team-settings-title">
          <p className="eyebrow text-mint">First step</p>
          <h2 id="team-settings-title" className="serif-accent mt-1.5 text-[28px] leading-[1.08] text-ink">
            Create your team.
          </h2>
          <p className="mt-2 max-w-xl text-xs leading-relaxed text-muted">
            Give the team a name and a one-line purpose. You become its lead developer, and
            invitations open as soon as the team exists.
          </p>
          <form onSubmit={saveTeam} className="mt-5 space-y-4">
            <FillForMe
              onFill={fillTeamDraft}
              description="In a hurry? ERGON can draft a team name and purpose. Your edits stay."
            />
            <Field label="Team name" htmlFor="team-name">
              <Input
                id="team-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  if (teamError) setTeamError("");
                }}
                placeholder="e.g. Product Engineering Team"
                autoFocus
              />
            </Field>
            <Field label="Description" htmlFor="team-description" optional>
              <Textarea
                id="team-description"
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="What is this team here to do?"
                className="min-h-28"
              />
            </Field>
            {teamError ? (
              <p role="alert" className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral">
                {teamError}
              </p>
            ) : null}
            <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] leading-relaxed text-faint">
                {dirtyTeam ? "Ready to create." : "Nothing is saved until you create the team."}
              </p>
              <Button type="submit" variant="primary" size="sm" disabled={!dirtyTeam}>
                Create team
              </Button>
            </div>
          </form>
          <ol className="mt-5 grid gap-2 border-t border-line pt-4 text-[11.5px] leading-relaxed text-muted sm:grid-cols-3">
            <li>
              <span className="font-medium text-ink">1. Create team</span>
              <br />
              Name it and state its purpose.
            </li>
            <li>
              <span className="font-medium text-ink">2. Invite people</span>
              <br />
              A supervisor and at least one developer.
            </li>
            <li>
              <span className="font-medium text-ink">3. Shape a sprint</span>
              <br />
              Set outcomes and assign responsibilities.
            </li>
          </ol>
        </GlassPanel>
      </div>
    );
  }

  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-12">
      <GlassPanel as="section" className="p-5 sm:p-6 xl:col-span-5" aria-labelledby="team-settings-title">
        <p className="eyebrow text-mint">Team profile</p>
        <h2 id="team-settings-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
          What this team is here to do
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Shown on profiles and in the sidebar. Keep it short enough that a new member understands
          it on day one.
        </p>
        <form onSubmit={saveTeam} className="mt-5 space-y-4">
          <FillForMe
            onFill={fillTeamDraft}
            description="In a hurry? ERGON can fill empty team details. Your edits stay."
          />
          <Field label="Team name" htmlFor="team-name">
            <Input
              id="team-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (teamError) setTeamError("");
              }}
            />
          </Field>
          <Field label="Description" htmlFor="team-description" optional>
            <Textarea
              id="team-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="min-h-28"
            />
          </Field>
          {teamError ? (
            <p role="alert" className="text-xs text-coral">
              {teamError}
            </p>
          ) : null}
          <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
            <p className="text-[11px] leading-relaxed text-faint">
              {dirtyTeam ? "Unsaved changes." : "Everything is saved."}
            </p>
            <div className="flex gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={!dirtyTeam}
                onClick={() => {
                  setName(activeTeam?.name ?? "");
                  setDescription(activeTeam?.description ?? "");
                  setTeamError("");
                }}
              >
                Discard
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={!dirtyTeam}>
                Save team
              </Button>
            </div>
          </div>
        </form>

        <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-line pt-5">
          <TeamCount label="Developers" value={developers.length} />
          <TeamCount label="Supervisors" value={supervisors.length} />
          <TeamCount label="Lead developers" value={leadDevelopers.length} />
        </div>
      </GlassPanel>

      <GlassPanel as="section" className="p-5 sm:p-6 xl:col-span-7" aria-labelledby="members-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-mint">Members &amp; roles</p>
            <h2 id="members-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
              {teamUsers.length} {teamUsers.length === 1 ? "person" : "people"} in {activeTeam?.name}
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted">
              Role changes take effect immediately in navigation and permissions. You cannot
              change your own role — another lead developer must do it.
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={() => setInviteOpen(true)}>
            <UserPlus aria-hidden="true" />
            Invite member
          </Button>
        </div>

        <ul className="mt-5 divide-y divide-line">
          {state.users.map((member) => {
            const membership = state.teamMembers.find((item) => item.userId === member.id);
            if (!membership) return null;
            const isSelf = member.id === state.currentUserId;
            return (
              <li key={member.id} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  <Avatar name={member.name} tone={member.avatarTone} size="md" />
                  <div className="min-w-0">
                    <Link
                      href={`/team/${member.id}`}
                      className="block truncate text-[13px] font-medium text-ink underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
                    >
                      {member.name}
                    </Link>
                    <p className="mt-0.5 truncate text-[11.5px] text-muted">
                      {member.title} · {member.email}
                    </p>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2.5 sm:justify-end">
                  <Badge tone={ROLE_TONE[member.role]}>{ROLE_LABELS[member.role]}</Badge>
                  <label htmlFor={`member-role-${member.id}`} className="sr-only">
                    Role for {member.name}
                  </label>
                  <Select
                    id={`member-role-${member.id}`}
                    value={member.role}
                    disabled={isSelf}
                    onChange={(event) => changeRole(member.id, event.target.value as Role)}
                    className="h-8 w-[184px] text-xs"
                    title={
                      isSelf
                        ? "You cannot change your own role. Ask another lead developer."
                        : `Change ${member.name}'s role`
                    }
                  >
                    <option value="developer">Developer</option>
                    <option value="supervisor">Supervisor</option>
                    <option value="lead">Lead Developer</option>
                  </Select>
                </div>
              </li>
            );
          })}
        </ul>

        <p className="mt-3 border-t border-line pt-3.5 text-[11px] leading-relaxed text-faint">
          Lead developers run setup, people, rules, sprints, and the board, own weekly plans
          and tasks, and review teammates&apos; plans and requests. Supervisors review plans,
          decide approval requests, and follow team insights. Developers own weekly plans,
          tasks, and requests, and raise approval requests from their tasks. Nobody can approve
          their own work. Notifications update automatically.
        </p>
      </GlassPanel>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="max-w-lg">
          <InviteForm
            onClose={() => setInviteOpen(false)}
            onInvited={() => setInviteOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TeamCount({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-tint/[0.03] p-3">
      <p className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-faint">{label}</p>
      <p className="serif-accent mt-1.5 text-[26px] leading-none text-ink">{value}</p>
    </div>
  );
}

function InviteForm({
  onClose,
  onInvited,
}: {
  onClose: () => void;
  onInvited: () => void;
}) {
  const state = useAppStore();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [role, setRole] = useState<Role>("developer");
  const [error, setError] = useState("");

  const fillDraft = () => {
    const suggestion = suggestInvite(state, role);
    const needsName = !name.trim();
    const needsEmail = !email.trim();
    const needsTitle = !title.trim();
    if (!needsName && !needsEmail && !needsTitle) {
      toast.message("Everything is already filled.");
      return;
    }
    if (needsName) setName(suggestion.name);
    if (needsEmail) setEmail(suggestion.email);
    if (needsTitle) setTitle(suggestion.title);
    if (error) setError("");
    toast.success("Invite draft filled. Edit anything you like.");
  };

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const result = state.inviteMember({ name, email, title, role });
    if (!result.ok) {
      setError(result.message ?? "Could not add the member.");
      return;
    }
    toast.success(result.message ?? "Member added.");
    onInvited();
  };

  return (
    <>
      <DialogHeader
        eyebrow="Invite member"
        title="Add someone to the team."
        description="They will appear in the team directory and can be assigned responsibilities immediately. In this mockup they are added right away — no email is sent."
      />
      <form onSubmit={submit} className="mt-5 space-y-4">
        <FillForMe
          onFill={fillDraft}
          description="Pick a role, then let ERGON fill the empty boxes."
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="invite-name">
            <Input
              id="invite-name"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                if (error) setError("");
              }}
              placeholder="e.g. Farah Nadhirah"
              autoFocus
            />
          </Field>
          <Field label="Email" htmlFor="invite-email">
            <Input
              id="invite-email"
              type="email"
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (error) setError("");
              }}
              placeholder="name@yourteam.org"
            />
          </Field>
          <Field label="Role / title" htmlFor="invite-title">
            <Input
              id="invite-title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Frontend Developer"
            />
          </Field>
          <Field label="ERGON role" htmlFor="invite-role">
            <Select
              id="invite-role"
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
            >
              <option value="developer">Developer</option>
              <option value="supervisor">Supervisor</option>
              <option value="lead">Lead Developer</option>
            </Select>
          </Field>
        </div>
        <div className="rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
          <p className="text-xs font-medium text-ink">{ROLE_LABELS[role]}</p>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            {ROLE_DESCRIPTIONS[role]}
          </p>
        </div>
        {error ? (
          <p role="alert" className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral">
            {error}
          </p>
        ) : null}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary">
            <UserPlus aria-hidden="true" />
            Add member
          </Button>
        </div>
      </form>
    </>
  );
}

// ---------------------------------------------------------------------------
// Sprint defaults (lead developer)
// ---------------------------------------------------------------------------

function SprintsTab() {
  const state = useAppStore();
  const [days, setDays] = useState(String(state.settings.workspace.defaultSprintDays));
  const [opens, setOpens] = useState(state.settings.workspace.planningOpensDay);
  const [due, setDue] = useState(state.settings.workspace.planDueDay);
  const [timezone, setTimezone] = useState(state.settings.workspace.timezone);
  const [error, setError] = useState("");
  const snapshot = JSON.stringify({
    days: Number(days),
    opens,
    due,
    timezone,
  });
  const saved = JSON.stringify({
    days: state.settings.workspace.defaultSprintDays,
    opens: state.settings.workspace.planningOpensDay,
    due: state.settings.workspace.planDueDay,
    timezone: state.settings.workspace.timezone,
  });
  const dirty = snapshot !== saved;
  const activeSprint = getActiveSprint(state);

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedDays = Number(days);
    if (!Number.isFinite(parsedDays) || parsedDays < 3 || parsedDays > 30) {
      setError("Sprint length must be between 3 and 30 days.");
      return;
    }
    const result = state.updateWorkspaceSettings({
      defaultSprintDays: parsedDays,
      planningOpensDay: opens,
      planDueDay: due,
      timezone,
    });
    if (!result.ok) {
      setError(result.message ?? "Could not save the defaults.");
      return;
    }
    toast.success("Workspace defaults saved.");
    setError("");
  };

  return (
    <div className="mt-4 grid gap-4 xl:grid-cols-12">
      <GlassPanel as="section" className="p-5 sm:p-6 xl:col-span-7" aria-labelledby="sprint-defaults-title">
        <p className="eyebrow text-mint">Sprint defaults</p>
        <h2 id="sprint-defaults-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
          A sensible starting point for the next sprint
        </h2>
        <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
          The sprint wizard pre-fills these values. Every lead developer can still adjust dates
          and timing for a specific sprint. Existing sprints are never changed by editing defaults.
        </p>

        <form onSubmit={submit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Default sprint length"
              htmlFor="default-days"
              hint="Between 3 and 30 days. The wizard pre-fills the end date."
            >
              <div className="relative">
                <Input
                  id="default-days"
                  type="number"
                  min={3}
                  max={30}
                  value={days}
                  onChange={(event) => {
                    setDays(event.target.value);
                    if (error) setError("");
                  }}
                  className="pr-14"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[10px] text-faint">
                  days
                </span>
              </div>
            </Field>
            <Field label="Team timezone" htmlFor="default-timezone">
              <Select
                id="default-timezone"
                value={timezone}
                onChange={(event) => setTimezone(event.target.value)}
              >
                {[...new Set([timezone, ...TIMEZONES])].map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Planning window opens"
              htmlFor="default-opens"
              hint="When developers are invited to shape next week's plan."
            >
              <Select id="default-opens" value={opens} onChange={(event) => setOpens(event.target.value)}>
                {[...new Set([opens, ...DAY_OPTIONS.slice(0, 7)])].map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </Select>
            </Field>
            <Field
              label="Weekly commitments due"
              htmlFor="default-due"
              hint="On-time submissions by this day earn planning XP."
            >
              <Select id="default-due" value={due} onChange={(event) => setDue(event.target.value)}>
                {[...new Set([due, ...DAY_OPTIONS.slice(0, 7)])].map((day) => (
                  <option key={day} value={day}>
                    {day}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <div className="rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.11em] text-faint">
              How this gets used
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-muted">
              Weekly plans and reviews are mapped to Mon–Sun calendar weeks inside the sprint. The
              due-day default decides whether a submission counts as on time for the planning XP
              rule. The timezone is stored for future identity and scheduling integrations.
            </p>
          </div>

          {error ? (
            <p role="alert" className="rounded-lg border border-coral/25 bg-coral/[0.06] px-3 py-2 text-xs leading-relaxed text-coral">
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] leading-relaxed text-faint">
              {dirty ? "You have unsaved changes." : "Defaults are saved."}
            </p>
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={!dirty}
                onClick={() => {
                  setDays(String(state.settings.workspace.defaultSprintDays));
                  setOpens(state.settings.workspace.planningOpensDay);
                  setDue(state.settings.workspace.planDueDay);
                  setTimezone(state.settings.workspace.timezone);
                  setError("");
                }}
              >
                Discard
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={!dirty}>
                Save defaults
              </Button>
            </div>
          </div>
        </form>
      </GlassPanel>

      <aside className="space-y-4 xl:col-span-5">
        <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="active-sprint-settings-title">
          <p className="eyebrow">In motion now</p>
          <h2 id="active-sprint-settings-title" className="mt-1.5 text-sm font-medium leading-snug text-ink">
            Current sprint
          </h2>
          {activeSprint ? (
            <>
              <p className="serif-accent mt-3 text-[24px] leading-[1.1] text-ink">
                {activeSprint.name}
              </p>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.07em] text-faint">
                {activeSprint.startDate} → {activeSprint.endDate} · {activeSprint.objectives.length} objectives
              </p>
              <Link
                href="/board"
                className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "mt-4")}
              >
                Open the sprint board
              </Link>
              <p className="mt-4 border-t border-line pt-3.5 text-[11px] leading-relaxed text-faint">
                This sprint keeps its own dates and objectives. Defaults above only affect future
                sprints created from the wizard.
              </p>
            </>
          ) : (
            <p className="mt-3 text-xs leading-relaxed text-muted">
              No active sprint. A lead developer can create one from the board.
            </p>
          )}
        </GlassPanel>

        <GlassPanel as="section" className="p-5">
          <p className="eyebrow">Planning rhythm</p>
          <div className="mt-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Planning opens</span>
              <span className="font-mono text-[10px] text-ink">{state.settings.workspace.planningOpensDay}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Commitments due</span>
              <span className="font-mono text-[10px] text-ink">{state.settings.workspace.planDueDay}</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Reflection</span>
              <span className="font-mono text-[10px] text-ink">End of each week</span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted">Sprint review</span>
              <span className="font-mono text-[10px] text-ink">After the final day</span>
            </div>
          </div>
        </GlassPanel>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Gamification (lead developer)
// ---------------------------------------------------------------------------

function GamificationTab() {
  const state = useAppStore();
  const enabledCount = state.settings.xpRules.filter((rule) => rule.enabled).length;

  return (
    <div className="mt-4 space-y-4">
      <GlassPanel as="section" className="p-5 sm:p-6" aria-labelledby="xp-rules-title">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow text-mint">XP rules</p>
            <h2 id="xp-rules-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
              Reward meaningful outcomes, not activity
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              Set the XP value for each kind of contribution, or switch a rule off. Changes affect
              future awards only — the existing ledger is never rewritten. Every award carries an
              idempotency key, so retries and repeated moves never pay twice.
            </p>
          </div>
          <Badge tone={enabledCount > 0 ? "mint" : "neutral"}>
            {enabledCount} of {state.settings.xpRules.length} rules on
          </Badge>
        </div>

        <div className="mt-5 divide-y divide-line rounded-2xl border border-line">
          {state.settings.xpRules.map((rule) => (
            <XpRuleRow key={rule.id} rule={rule} />
          ))}
        </div>

        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-line bg-tint/[0.03] px-3.5 py-3">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
          <p className="text-[11.5px] leading-relaxed text-muted">
            <span className="font-medium text-ink">No leaderboards by design.</span> XP and badges
            recognise consistency, ownership, and helping the team. Supervisors never see
            individual XP totals or a ranked list; team insights only show participation and shared
            outcomes.
          </p>
        </div>
      </GlassPanel>

      <div className="grid gap-4 xl:grid-cols-12">
        <GlassPanel as="section" className="p-5 sm:p-6 xl:col-span-7" aria-labelledby="levels-title">
          <p className="eyebrow text-mint">Levels</p>
          <h2 id="levels-title" className="mt-1.5 text-[15px] font-medium leading-snug text-ink">
            How contribution adds up
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted">
            Levels use cumulative XP thresholds. Thresholds and titles are fixed in this mockup,
            while XP values above are configurable.
          </p>
          <ol className="mt-4 grid gap-2 sm:grid-cols-2">
            {LEVEL_THRESHOLDS.map((threshold, index) => {
              const currentLevel = state.users.some((user) => {
                const xp = state.xpTransactions
                  .filter(
                    (tx) => tx.userId === user.id && tx.teamId === state.activeTeamId,
                  )
                  .reduce((sum, tx) => sum + tx.amount, 0);
                return xp >= threshold && xp < (LEVEL_THRESHOLDS[index + 1] ?? Infinity);
              });
              return (
                <li
                  key={threshold}
                  className={cn(
                    "flex items-center gap-3 rounded-xl border px-3 py-2.5",
                    index === 0
                      ? "border-mint/20 bg-mint/[0.04]"
                      : "border-line bg-tint/[0.03]",
                  )}
                >
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-line bg-tint/[0.035] font-serif text-[18px] leading-none text-ink">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-medium text-ink">{LEVEL_TITLES[index]}</span>
                    <span className="mt-0.5 block font-mono text-[9.5px] uppercase tracking-[0.06em] text-faint">
                      {threshold} XP
                      {Number.isFinite(LEVEL_THRESHOLDS[index + 1])
                        ? ` · next at ${LEVEL_THRESHOLDS[index + 1]}`
                        : " · top level"}
                    </span>
                  </span>
                  {currentLevel ? (
                    <span className="size-1.5 shrink-0 rounded-full bg-mint" aria-label="At least one developer is at this level" title="At least one developer is at this level" />
                  ) : null}
                </li>
              );
            })}
          </ol>
        </GlassPanel>

        <aside className="space-y-4 xl:col-span-5">
          <GlassPanel as="section" className="p-5 sm:p-6">
            <p className="eyebrow text-mint">Streak protection</p>
            <h2 className="mt-1.5 text-sm font-medium leading-snug text-ink">
              Legitimate blockers never break a streak.
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-muted">
              ERGON does not punish people for documenting a blocker, waiting on a dependency, or
              absorbing a changed requirement. In the product rules, a documented protected week
              keeps the streak alive. This policy is fixed — it is not a configurable penalty.
            </p>
          </GlassPanel>

          <GlassPanel as="section" className="p-5 sm:p-6">
            <p className="eyebrow">What is fixed in this mockup</p>
            <ul className="mt-3 space-y-2 text-[11.5px] leading-relaxed text-muted">
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
                Award rules, idempotency, and the XP ledger.
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
                Six badge definitions and their unlock conditions.
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
                Team achievements, including “Everyone has a plan”.
              </li>
              <li className="flex items-start gap-2">
                <Check className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
                The choice not to show XP leaderboards.
              </li>
            </ul>
            <p className="mt-3 text-[11px] leading-relaxed text-faint">
              The values and on/off state of XP rules above are saved and used by future awards in
              this workspace.
            </p>
          </GlassPanel>
        </aside>
      </div>
    </div>
  );
}

function XpRuleRow({ rule }: { rule: XpRule }) {
  const state = useAppStore();
  const [value, setValue] = useState(String(rule.xp));

  const commit = () => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000) {
      toast.error("XP values must be between 0 and 1000.");
      setValue(String(rule.xp));
      return;
    }
    if (Math.round(parsed) === rule.xp) return;
    const result = state.updateXpRule(rule.id, { xp: Math.round(parsed) });
    if (!result.ok) {
      toast.error(result.message ?? "Could not update the XP rule.");
      setValue(String(rule.xp));
      return;
    }
    setValue(String(Math.round(parsed)));
    toast.success(`${rule.label}: now ${Math.round(parsed)} XP for future awards.`);
  };

  return (
    <div
      className={cn(
        "flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between",
        !rule.enabled && "opacity-65",
      )}
    >
      <div className="min-w-0 sm:max-w-md">
        <p className="text-[13px] font-medium leading-snug text-ink">{rule.label}</p>
        <p className="mt-1 text-xs leading-relaxed text-muted">{rule.description}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <div className="relative">
          <label htmlFor={`xp-${rule.id}`} className="sr-only">
            XP for {rule.label}
          </label>
          <Input
            id={`xp-${rule.id}`}
            type="number"
            min={0}
            max={1000}
            step={5}
            value={value}
            disabled={!rule.enabled}
            onChange={(event) => setValue(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              }
            }}
            className="h-8 w-[92px] pr-8 text-right font-mono text-xs tabular-nums"
          />
          <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-[9px] text-faint">
            XP
          </span>
        </div>
        <span className="inline-flex items-center gap-2">
          <Switch
            checked={rule.enabled}
            onCheckedChange={(checked) => {
              const result = state.updateXpRule(rule.id, { enabled: checked });
              if (!result.ok) {
                toast.error(result.message ?? "Could not update the XP rule.");
                return;
              }
              toast.success(
                `${rule.label} ${checked ? "enabled" : "disabled"} for future awards.`,
              );
            }}
            label={`${rule.enabled ? "Disable" : "Enable"} ${rule.label}`}
          />
          <span className="w-12 font-mono text-[9px] uppercase tracking-[0.06em] text-faint">
            {rule.enabled ? "On" : "Off"}
          </span>
        </span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Roles & permissions (lead developer)
// ---------------------------------------------------------------------------

function RolesTab() {
  const state = useAppStore();
  const roleCounts: Record<Role, number> = {
    developer: state.users.filter((user) => user.role === "developer").length,
    supervisor: state.users.filter((user) => user.role === "supervisor").length,
    lead: state.users.filter((user) => user.role === "lead").length,
  };

  return (
    <div className="mt-4 space-y-4">
      <div className="grid gap-3 lg:grid-cols-3">
        {ROLE_ORDER.map((role) => {
          const Icon = ROLE_ICON[role];
          return (
            <GlassPanel as="section" key={role} className="p-5" aria-labelledby={`role-card-${role}`}>
              <div className="flex items-start justify-between gap-3">
                <span
                  className={cn(
                    "inline-flex size-9 items-center justify-center rounded-xl border",
                    role === "lead"
                      ? "border-violet/20 bg-violet/[0.07] text-violet"
                      : role === "supervisor"
                        ? "border-mint/20 bg-mint/[0.07] text-mint"
                        : "border-info/20 bg-info/[0.07] text-info",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <Badge tone={ROLE_TONE[role]}>
                  {roleCounts[role]} {roleCounts[role] === 1 ? "person" : "people"}
                </Badge>
              </div>
              <h2 id={`role-card-${role}`} className="serif-accent mt-4 text-[27px] leading-none text-ink">
                {ROLE_LABELS[role]}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-muted">{ROLE_DESCRIPTIONS[role]}</p>
            </GlassPanel>
          );
        })}
      </div>

      <GlassPanel as="section" className="overflow-hidden" aria-labelledby="matrix-title">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <p className="eyebrow text-mint">Permission matrix</p>
            <h2 id="matrix-title" className="mt-1.5 text-sm font-medium text-ink">
              One map for navigation, actions, and API checks
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              Roles are intentionally simple. Each capability is either part of a role or it is
              not. Nobody can edit another developer&apos;s weekly plan.
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-tint/[0.03] px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.08em] text-faint">
            <Lock className="size-3" aria-hidden="true" />
            Fixed in this mockup
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="px-5 py-3 font-mono text-[9.5px] font-medium uppercase tracking-[0.12em] text-faint sm:px-6">
                  Capability
                </th>
                {ROLE_ORDER.map((role) => (
                  <th
                    key={role}
                    scope="col"
                    className="w-[130px] px-4 py-3 text-center font-mono text-[9.5px] font-medium uppercase tracking-[0.1em] text-muted"
                  >
                    {ROLE_LABELS[role]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {PERMISSION_MATRIX.map((row) => (
                <tr key={row.label}>
                  <th scope="row" className="px-5 py-3.5 align-top font-normal sm:px-6">
                    <span className="block text-[13px] font-medium leading-snug text-ink">
                      {row.label}
                    </span>
                    <span className="mt-0.5 block max-w-md text-[11.5px] leading-relaxed text-muted">
                      {row.description}
                    </span>
                  </th>
                  {ROLE_ORDER.map((role) => {
                    const value = row.roles[role];
                    return (
                      <td key={role} className="px-4 py-3.5 text-center align-top">
                        {value === true ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-mint/20 bg-mint/[0.07] px-2 py-1 font-mono text-[9px] uppercase leading-none tracking-[0.06em] text-mint">
                            <Check className="size-3" aria-hidden="true" />
                            Yes
                          </span>
                        ) : value === "scoped" ? (
                          <span className="inline-flex items-center rounded-full border border-info/20 bg-info/[0.07] px-2 py-1 font-mono text-[9px] uppercase leading-none tracking-[0.06em] text-info">
                            Own only
                          </span>
                        ) : (
                          <span className="inline-flex size-6 items-center justify-center rounded-full border border-line text-faint" aria-label="No access">
                            <span className="h-px w-2.5 bg-faint" aria-hidden="true" />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="max-w-2xl text-[11px] leading-relaxed text-faint">
            These role definitions are read-only in the mockup. To change what someone can access,
            change their role in the Team tab. You cannot remove the last lead developer or change
            your own role.
          </p>
          <Link
            href="/settings?tab=team"
            className={cn(buttonVariants({ variant: "secondary", size: "sm" }), "shrink-0")}
          >
            Manage role assignments
          </Link>
        </div>
      </GlassPanel>

      <div className="grid gap-3 lg:grid-cols-2">
        <GlassPanel as="section" className="p-5">
          <p className="eyebrow text-mint">Where theory meets the UI</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            The same permission map removes navigation items you cannot use, blocks Team Insights
            from developers, keeps plan reviews and approvals with supervisors, and lets lead
            developers run setup, plan their own work, and run the board without approving plans. Try switching persona in
            the top bar to see the app reshape around the role.
          </p>
        </GlassPanel>
        <GlassPanel as="section" className="p-5">
          <p className="eyebrow text-mint">Audited by default</p>
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Plan reviews, approval decisions, role changes, and invitations write an activity
            record. The History tab in Approvals shows the decision trail to supervisors and the
            people involved.
          </p>
        </GlassPanel>
      </div>
    </div>
  );
}
