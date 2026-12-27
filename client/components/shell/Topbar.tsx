"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Check, ChevronDown, Menu, Moon, RotateCcw, Sun, UserRound } from "lucide-react";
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
import { getUnreadCount, getUser } from "@/lib/domain";
import { ROLE_LABELS } from "@/lib/format";
import { isPathAllowed, navItemForPath } from "@/lib/navigation";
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
  const user = getUser(state, state.currentUserId) ?? state.users[0];
  const unread = getUnreadCount(state, user.id);
  const navItem = navItemForPath(pathname);
  const pageLabel = pathname.startsWith("/team/")
    ? "Team profile"
    : (navItem?.label ?? "Workspace");

  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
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
        <span className="truncate text-[13px] text-muted">{pageLabel}</span>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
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
    </header>
  );
}
