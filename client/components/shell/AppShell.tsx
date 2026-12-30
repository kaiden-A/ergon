"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { toast } from "@/lib/toast";
import { GlassPanel } from "@/components/glass/glass-panel";
import { GlassPane } from "@/components/neoteric/glass-pane";
import { NotificationsSheet } from "@/components/shell/NotificationsSheet";
import { Sidebar } from "@/components/shell/Sidebar";
import { Topbar } from "@/components/shell/Topbar";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogTitle, SheetContent } from "@/components/ui/dialog";
import { getUser } from "@/lib/domain";
import { ROLE_LABELS } from "@/lib/format";
import {
  isPathAllowed,
  mobileNavForRole,
} from "@/lib/navigation";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const state = useAppStore();
  const user = getUser(state, state.currentUserId) ?? state.users[0];
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const handleReset = () => {
    state.resetDemo();
    setMobileOpen(false);
    setNotificationsOpen(false);
    router.push("/");
    toast.success("Workspace cleared. You're back to a fresh, empty workspace.");
  };

  const allowed = isPathAllowed(user.role, pathname);
  const mobileNav = mobileNavForRole(user.role);

  return (
    <div className="ergon-shell min-h-screen lg:grid lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)] lg:gap-3 lg:p-3">
      <a
        href="#main-content"
        className="sr-only z-[70] rounded-lg bg-mint px-3 py-2 text-sm font-medium text-accent-contrast focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <div className="sticky top-3 hidden h-[calc(100vh-1.5rem)] lg:block">
        <Sidebar onReset={handleReset} />
      </div>

      <div className="min-w-0">
        <Topbar
          onOpenMenu={() => setMobileOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
          onReset={handleReset}
        />

        <main
          id="main-content"
          className="relative mx-auto w-full max-w-[1400px] px-4 pb-28 pt-3 sm:px-6 lg:px-4 lg:pb-10 lg:pt-1"
        >
          {allowed ? (
            children
          ) : (
            <GlassPanel className="mx-auto flex max-w-lg flex-col items-center px-6 py-16 text-center sm:px-10 sm:py-20">
              <span className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-tint/[0.055] text-muted">
                <Lock className="size-5" aria-hidden="true" />
              </span>
              <p className="eyebrow text-mint">Role-gated area</p>
              <h1 className="serif-accent mt-2 text-4xl leading-[1.05] text-ink">
                This page isn&apos;t part of your role.
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
                You&apos;re viewing ERGON as {user.name} ({ROLE_LABELS[user.role]}). This
                area belongs to another role. Switch persona in the top bar to see this view.
              </p>
              <Link href="/" className={cn(buttonVariants({ variant: "primary" }), "mt-6")}>
                Back to overview
              </Link>
            </GlassPanel>
          )}
        </main>
      </div>

      <div className="fixed inset-x-3 bottom-3 z-30 lg:hidden">
        <GlassPane
          as="nav"
          aria-label="Primary mobile navigation"
          radius={26}
          className="flex items-stretch px-1.5 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1.5"
        >
          <div
            className="grid w-full items-stretch"
            style={{ gridTemplateColumns: `repeat(${Math.max(1, mobileNav.length)}, minmax(0, 1fr))` }}
          >
            {mobileNav.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-[54px] flex-col items-center justify-center gap-1 rounded-[18px] text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint/60",
                    active
                      ? "bg-tint/[0.1] text-ink ring-1 ring-inset ring-tint/[0.1]"
                      : "text-muted hover:bg-tint/[0.05] hover:text-ink",
                  )}
                >
                  <Icon
                    className={cn("size-[18px]", active ? "text-mint" : "text-muted")}
                    aria-hidden="true"
                  />
                  {item.shortLabel}
                </Link>
              );
            })}
          </div>
        </GlassPane>
      </div>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="max-w-[310px] gap-0 p-0">
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <Sidebar embedded onNavigate={() => setMobileOpen(false)} onReset={handleReset} />
        </SheetContent>
      </Dialog>

      <NotificationsSheet
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
      />
    </div>
  );
}
