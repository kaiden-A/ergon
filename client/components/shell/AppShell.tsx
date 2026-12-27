"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { toast } from "sonner";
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
    <div className="app-canvas min-h-screen lg:grid lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]">
      <a
        href="#main-content"
        className="sr-only z-[70] rounded-lg bg-mint px-3 py-2 text-sm font-medium text-accent-contrast focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Skip to content
      </a>

      <div className="sticky top-0 hidden h-screen lg:block">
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
          className="relative mx-auto w-full max-w-[1400px] px-4 pb-28 pt-6 sm:px-6 md:pt-7 lg:px-8 lg:pb-12"
        >
          {allowed ? (
            children
          ) : (
            <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
              <span className="mb-5 inline-flex size-12 items-center justify-center rounded-2xl border border-line bg-tint/[0.045] text-muted">
                <Lock className="size-5" aria-hidden="true" />
              </span>
              <p className="eyebrow text-mint">Role-gated area</p>
              <h1 className="serif-accent mt-2 text-4xl leading-[1.05]">
                This page isn&apos;t part of your role.
              </h1>
              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted">
                You&apos;re viewing ERGON as {user.name} ({ROLE_LABELS[user.role]}). This
                area belongs to another role. Switch persona in the top bar to see this view.
              </p>
              <Link href="/" className={cn(buttonVariants({ variant: "primary" }), "mt-6")}>
                Back to overview
              </Link>
            </div>
          )}
        </main>
      </div>

      <nav
        aria-label="Primary mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-rail/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        <div
          className="mx-auto grid max-w-lg items-stretch px-2"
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
                  "relative flex h-[60px] flex-col items-center justify-center gap-1 text-[10px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint/60",
                  active ? "text-mint" : "text-faint hover:text-muted",
                )}
              >
                {active ? (
                  <span className="absolute top-0 h-[2px] w-6 rounded-full bg-mint" />
                ) : null}
                <Icon className="size-[18px]" aria-hidden="true" />
                {item.shortLabel}
              </Link>
            );
          })}
        </div>
      </nav>

      <Dialog open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="max-w-[300px] border-r border-line p-0">
          <DialogTitle className="sr-only">Navigation</DialogTitle>
          <Sidebar onNavigate={() => setMobileOpen(false)} onReset={handleReset} />
        </SheetContent>
      </Dialog>

      <NotificationsSheet
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
      />
    </div>
  );
}
