"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  Building2,
  Check,
  ChevronDown,
  Download,
  Menu,
  Moon,
  RotateCcw,
  Sun,
  UserRound,
} from "lucide-react";
import { GlassPane } from "@/components/neoteric/glass-pane";
import { InstallDialog } from "@/components/pwa/InstallDialog";
import { BrandMark } from "@/components/shell/Brand";
import { Avatar } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  getActiveTeam,
  getTeamUsers,
  getTeamsForUser,
  getUnreadCount,
  getUser,
} from "@/lib/domain";
import { ROLE_LABELS } from "@/lib/format";
import { isPathAllowed, navItemForPath } from "@/lib/navigation";
import { usePwa } from "@/lib/pwa";
import { useAppStore } from "@/lib/store";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

export function Topbar({
  onOpenMenu,
  onOpenNotifications,
  onReset,
}: {
  onOpenMenu: () => void;
  onOpenNotifications: () => void;
  onReset: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const state = useAppStore();
  const { theme, toggleTheme } = useTheme();
  const pwa = usePwa();
  const [installOpen, setInstallOpen] = useState(false);
  const user = getUser(state, state.currentUserId) ?? state.users[0];
  const unread = getUnreadCount(state, user.id);
  const activeTeam = getActiveTeam(state);
  const teams = getTeamsForUser(state, user.id);
  const navItem = navItemForPath(pathname);
  const pageLabel = pathname.startsWith("/team/")
    ? "Team profile"
    : (navItem?.label ?? "Workspace");

  const switchTeam = (teamId: string) => {
    if (teamId === activeTeam?.id) return;
    state.setActiveTeam(teamId);
    if (pathname.startsWith("/team/")) {
      router.push("/workspace");
    } else if (pathname === "/settings") {
      router.push("/settings?tab=team");
    } else {
      router.push(pathname);
    }
  };

  return (
    <div className="sticky top-2 z-30 mx-2 mb-2 lg:top-3 lg:mx-0 lg:mb-3">
      <GlassPane
        as="header"
        radius={22}
        className="flex h-14 items-center justify-between gap-3 px-3 sm:px-4"
      >
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label="Open navigation"
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 lg:hidden"
        >
          <Menu className="size-4" aria-hidden="true" />
        </button>
        <Link
          href="/"
          aria-label="ERGON home"
          className="inline-flex items-center lg:hidden"
        >
          <BrandMark size={26} />
        </Link>
        <span className="hidden truncate text-[13px] text-muted md:inline">{pageLabel}</span>
        <span className="hidden h-4 w-px bg-line md:block" aria-hidden="true" />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Switch team. Current team: ${activeTeam?.name ?? "No team yet"}`}
              title="Switch active team"
              className="inline-flex min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-ink transition-colors hover:bg-tint/[0.06] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
            >
              <Building2 className="size-3.5 shrink-0 text-mint" aria-hidden="true" />
              <span className="max-w-[106px] truncate sm:max-w-[190px]">
                {activeTeam?.name ?? "No team yet"}
              </span>
              <ChevronDown className="size-3.5 shrink-0 text-faint" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-[276px]">
            <DropdownMenuLabel>Team context</DropdownMenuLabel>
            {teams.length === 0 ? (
              <p className="px-2 py-2 text-xs leading-relaxed text-muted">
                No teams yet. Create one in Workspace to give the board a home.
              </p>
            ) : (
              teams.map((team) => {
                const current = team.id === activeTeam?.id;
                return (
                  <DropdownMenuItem
                    key={team.id}
                    onSelect={() => switchTeam(team.id)}
                    className={cn("py-2", current && "bg-mint/[0.06]")}
                  >
                    <span
                      className={cn(
                        "inline-flex size-7 shrink-0 items-center justify-center rounded-lg border",
                        current
                          ? "border-mint/25 bg-mint/[0.08] text-mint"
                          : "border-line bg-tint/[0.035] text-muted",
                      )}
                    >
                      <Building2 className="size-3.5" aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium leading-tight">
                        {team.name}
                      </span>
                      <span className="mt-0.5 block truncate font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
                        {getTeamUsers(state, team.id).length} member
                        {getTeamUsers(state, team.id).length === 1 ? "" : "s"}
                      </span>
                    </span>
                    {current ? (
                      <Check className="size-3.5 text-mint" aria-hidden="true" />
                    ) : null}
                  </DropdownMenuItem>
                );
              })
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                router.push("/workspace");
              }}
            >
              <Building2 className="size-4 text-muted" aria-hidden="true" />
              All teams in Workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
        {pwa.standalone || pwa.installed ? null : (
          <button
            type="button"
            onClick={() => setInstallOpen(true)}
            aria-label="Install app"
            title="Install ERGON on this device"
            className="relative inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
          >
            <Download className="size-4" aria-hidden="true" />
            {pwa.canInstall ? (
              <span
                className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-mint"
                aria-hidden="true"
              />
            ) : null}
          </button>
        )}

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
        >
          {theme === "dark" ? (
            <Sun className="size-4" aria-hidden="true" />
          ) : (
            <Moon className="size-4" aria-hidden="true" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label={
            unread > 0
              ? `Open notifications, ${unread} unread`
              : "Open notifications"
          }
          className="relative inline-flex size-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
        >
          <Bell className="size-4" aria-hidden="true" />
          {unread > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-mint px-1 font-mono text-[9px] font-semibold leading-none text-accent-contrast">
              {unread > 9 ? "9+" : unread}
            </span>
          ) : null}
        </button>

        <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" aria-hidden="true" />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-2 rounded-lg py-1 pl-1 pr-2 text-left transition-colors hover:bg-tint/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
              aria-label="Switch persona"
            >
              <Avatar name={user.name} tone={user.avatarTone} size="sm" />
              <span className="hidden min-w-0 flex-col sm:flex">
                <span className="max-w-[118px] truncate text-xs font-medium leading-tight text-ink">
                  {user.name}
                </span>
                <span className="mt-0.5 text-[10px] leading-none text-faint">
                  {ROLE_LABELS[user.role]}
                </span>
              </span>
              <ChevronDown className="size-3.5 text-faint" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-[280px]">
            <DropdownMenuLabel>View as</DropdownMenuLabel>
            {state.users.map((person) => {
              const current = person.id === user.id;
              return (
                <DropdownMenuItem
                  key={person.id}
                  onSelect={() => {
                    state.setCurrentUser(person.id);
                    if (!isPathAllowed(person.role, pathname)) {
                      router.push("/");
                    }
                  }}
                  className={cn("py-2", current && "bg-mint/[0.06]")}
                >
                  <Avatar name={person.name} tone={person.avatarTone} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium leading-tight">
                      {person.name}
                    </span>
                    <span className="mt-0.5 block truncate font-mono text-[9.5px] uppercase tracking-[0.08em] text-faint">
                      {ROLE_LABELS[person.role]} · {person.title}
                    </span>
                  </span>
                  {current ? (
                    <Check className="size-3.5 text-mint" aria-hidden="true" />
                  ) : null}
                </DropdownMenuItem>
              );
            })}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onSelect={() => {
                router.push(`/team/${user.id}`);
              }}
            >
              <UserRound className="size-4 text-muted" aria-hidden="true" />
              View my profile
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={onReset}
              className="text-muted"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset workspace
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      </GlassPane>

      <InstallDialog open={installOpen} onOpenChange={setInstallOpen} />
    </div>
  );
}
