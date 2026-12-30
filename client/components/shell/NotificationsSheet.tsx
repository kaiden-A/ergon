"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Award,
  Bell,
  CalendarRange,
  CheckCheck,
  ClipboardCheck,
  Flag,
  Info,
  NotebookPen,
  Settings,
  ShieldCheck,
} from "lucide-react";
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  SheetContent,
} from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmented } from "@/components/ui/segmented";
import {
  getNotificationsForUser,
  getUnreadCount,
  getUser,
} from "@/lib/domain";
import { relativeTime } from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { NotificationKind } from "@/lib/types";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<NotificationKind, typeof Bell> = {
  sprint: Flag,
  planning: CalendarRange,
  plan_review: ClipboardCheck,
  approval: ShieldCheck,
  blocker: AlertTriangle,
  review: NotebookPen,
  achievement: Award,
  system: Settings,
};

const KIND_TONE: Record<NotificationKind, string> = {
  sprint: "border-mint/20 bg-mint/10 text-mint",
  planning: "border-info/20 bg-info/10 text-info",
  plan_review: "border-info/20 bg-info/10 text-info",
  approval: "border-amber/20 bg-amber/10 text-amber",
  blocker: "border-coral/20 bg-coral/10 text-coral",
  review: "border-violet/20 bg-violet/10 text-violet",
  achievement: "border-mint/20 bg-mint/10 text-mint",
  system: "border-line bg-tint/[0.05] text-muted",
};

export function NotificationsSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const state = useAppStore();
  const user = getUser(state, state.currentUserId) ?? state.users[0];
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const notifications = useMemo(
    () => getNotificationsForUser(state, user.id),
    [state, user.id],
  );
  const unread = getUnreadCount(state, user.id);
  const visible = filter === "unread" ? notifications.filter((n) => !n.readAt) : notifications;

  const handleOpenChange = (next: boolean) => {
    if (!next) setFilter("all");
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        className="max-w-[430px]"
        aria-describedby="notifications-description"
      >
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 pb-4 pt-5 pr-14">
        <div>
          <p className="eyebrow text-mint">Inbox</p>
          <DialogTitle className="serif-accent mt-1.5 text-[28px] leading-none">
            Notifications
          </DialogTitle>
          <DialogDescription
            id="notifications-description"
            className="mt-2 text-xs leading-relaxed text-muted"
          >
            Things that need your attention, not every move on the board.
          </DialogDescription>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <Segmented
          ariaLabel="Filter notifications"
          size="sm"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: notifications.length },
            { value: "unread", label: "Unread", count: unread },
          ]}
        />
        <button
          type="button"
          disabled={unread === 0}
          onClick={() => void state.markAllNotificationsRead()}
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-tint/[0.06] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 disabled:pointer-events-none disabled:opacity-40"
        >
          <CheckCheck className="size-3.5" aria-hidden="true" />
          Mark all read
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {visible.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={filter === "unread" ? "You're all caught up" : "No notifications yet"}
            description={
              filter === "unread"
                ? "Nothing unread right now. New updates from your team will land here."
                : "Updates about plans, approvals, blockers, and sprint milestones will show up here."
            }
          />
        ) : (
          <div className="space-y-1">
            {visible.map((notification) => {
              const Icon = KIND_ICON[notification.kind] ?? Info;
              return (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => {
                    void state.markNotificationRead(notification.id);
                    onOpenChange(false);
                    router.push(notification.href);
                  }}
                  className={cn(
                    "group flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60",
                    notification.readAt
                      ? "border-transparent hover:border-line hover:bg-tint/[0.035]"
                      : "border-line bg-tint/[0.04] hover:border-line-strong hover:bg-tint/[0.055]",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-xl border",
                      KIND_TONE[notification.kind] ?? KIND_TONE.system,
                    )}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-3">
                      <span
                        className={cn(
                          "text-[13px] leading-snug",
                          notification.readAt ? "font-medium text-muted" : "font-medium text-ink",
                        )}
                      >
                        {notification.title}
                      </span>
                      {!notification.readAt ? (
                        <span
                          className="mt-1.5 size-1.5 shrink-0 rounded-full bg-mint"
                          aria-label="Unread"
                        />
                      ) : null}
                    </span>
                    <span className="mt-1 block text-xs leading-relaxed text-muted">
                      {notification.body}
                    </span>
                    <span className="mt-1.5 block font-mono text-[10px] uppercase tracking-[0.08em] text-faint">
                      {relativeTime(notification.createdAt, state.demoNow)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="border-t border-line px-5 py-3">
        <p className="text-[11px] leading-relaxed text-faint">
          Notifications are triggered by workspace events. Reminder schedules live in Settings.
        </p>
      </div>
      </SheetContent>
    </Dialog>
  );
}
