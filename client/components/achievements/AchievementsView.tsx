"use client";

import {
  Award,
  CalendarCheck,
  CheckCircle2,
  Flag,
  GitCommitHorizontal,
  Lightbulb,
  Lock,
  NotebookPen,
  Target,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { PageHeader, SectionHeader } from "@/components/common/PageHeader";
import { Avatar } from "@/components/ui/avatar";
import { Progress, RingProgress } from "@/components/ui/progress";
import {
  getActiveSprint,
  getCurrentUser,
  getDevelopers,
  getLevelInfo,
  getRecentRecognition,
  getStreak,
  getTeamAchievementProgress,
  getTeamRecognitionCount,
  getUserAchievements,
  getXpTotal,
  getXpTransactionsForUser,
} from "@/lib/domain";
import { isDeveloperRole } from "@/lib/permissions";
import { TONE_CHIP, fmtDate, fmtDateTime, relativeTime } from "@/lib/format";
import { useAppStore } from "@/lib/store";
import type { GoalTone, XpRuleId } from "@/lib/types";
import { cn } from "@/lib/utils";
import { GlassPanel } from "@/components/glass/glass-panel";

const BADGE_ICONS: Record<string, LucideIcon> = {
  "git-commit": GitCommitHorizontal,
  "calendar-check": CalendarCheck,
  flag: Flag,
  wrench: Wrench,
  lightbulb: Lightbulb,
  users: Users,
};

const RULE_ICON: Record<XpRuleId, LucideIcon> = {
  task_completed: CheckCircle2,
  weekly_plan_on_time: CalendarCheck,
  weekly_review: NotebookPen,
  blocker_resolved: Wrench,
  self_initiated: Lightbulb,
  objective_shipped: Target,
  sprint_finished: Flag,
};

const RULE_TONE: Record<XpRuleId, string> = {
  task_completed: "border-mint/20 bg-mint/[0.08] text-mint",
  weekly_plan_on_time: "border-info/20 bg-info/[0.08] text-info",
  weekly_review: "border-violet/20 bg-violet/[0.08] text-violet",
  blocker_resolved: "border-amber/20 bg-amber/[0.08] text-amber",
  self_initiated: "border-violet/20 bg-violet/[0.08] text-violet",
  objective_shipped: "border-mint/20 bg-mint/[0.08] text-mint",
  sprint_finished: "border-amber/20 bg-amber/[0.08] text-amber",
};

const TONE_TEXT: Record<GoalTone, string> = {
  mint: "text-mint",
  sky: "text-info",
  violet: "text-violet",
  amber: "text-amber",
  coral: "text-coral",
};

const TONE_BORDER: Record<GoalTone, string> = {
  mint: "border-mint/25 bg-mint/[0.07]",
  sky: "border-info/25 bg-info/[0.07]",
  violet: "border-violet/25 bg-violet/[0.07]",
  amber: "border-amber/25 bg-amber/[0.07]",
  coral: "border-coral/25 bg-coral/[0.07]",
};

export function AchievementsView() {
  const state = useAppStore();
  const user = getCurrentUser(state);
  return (
    <>
      <PageHeader
        eyebrow={`Achievements · ${getActiveSprint(state)?.code ?? "Workspace"}`}
        title="Momentum, not a scoreboard."
        description={
          isDeveloperRole(user.role)
            ? "Consistency, ownership, and delivered outcomes. No leaderboards."
            : "Recognition for consistency, ownership, and shared outcomes."
        }
      />

      {isDeveloperRole(user.role) ? (
        <DeveloperAchievements userId={user.id} />
      ) : (
        <TeamRecognition />
      )}

      <TeamAchievementsSection />
    </>
  );
}

// ---------------------------------------------------------------------------
// Developer
// ---------------------------------------------------------------------------

function DeveloperAchievements({ userId }: { userId: string }) {
  const state = useAppStore();
  const xp = getXpTotal(state, userId);
  const level = getLevelInfo(xp);
  const streak = getStreak(state, userId);
  const badges = getUserAchievements(state, userId);
  const earnedCount = badges.filter((badge) => badge.earnedAt).length;
  const transactions = getXpTransactionsForUser(state, userId);

  return (
    <>
      <GlassPanel as="section" className="flex flex-col gap-5 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between" aria-label="Your momentum">
        <div className="flex items-center gap-4">
          <RingProgress
            value={level.progress}
            size={72}
            stroke={4}
            tone="mint"
            label={`Level ${level.level} progress`}
          >
            <span className="font-serif text-[26px] leading-none text-ink">
              {level.level}
            </span>
          </RingProgress>
          <div>
            <p className="text-sm font-medium text-ink">
              Level {level.level} · {level.title}
            </p>
            <p className="mt-1 text-xs text-muted">
              {xp.toLocaleString()} XP
              {level.nextThreshold ? ` · ${level.xpToNext} XP to next level` : " · top level"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-6 border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <MiniStat value={`${earnedCount}/${badges.length}`} label="Badges" />
          <MiniStat value={`${streak.planningCount} wk`} label="Plan streak" />
          <MiniStat value={`${streak.reviewCount} wk`} label="Reflection streak" />
        </div>
      </GlassPanel>

      <section className="mt-6" aria-labelledby="badges-title">
        <SectionHeader
          id="badges-title"
          title="Badges"
          description="Earned once, for things that matter."
        />
        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {badges.map(({ achievement, earnedAt }) => {
            const Icon = BADGE_ICONS[achievement.icon] ?? Award;
            const earned = Boolean(earnedAt);
            return (
              <article
                key={achievement.id}
                className={cn(
                  "flex items-start gap-3.5 rounded-[14px] border p-4",
                  earned ? "border-line bg-surface" : "border-dashed border-line bg-transparent",
                )}
              >
                <span
                  className={cn(
                    "relative inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2",
                    earned
                      ? cn(TONE_BORDER[achievement.tone], TONE_TEXT[achievement.tone])
                      : "border-line text-faint",
                  )}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  {!earned ? (
                    <span className="absolute -bottom-0.5 -right-0.5 inline-flex size-4 items-center justify-center rounded-full border border-surface bg-hover text-faint">
                      <Lock className="size-2" aria-hidden="true" />
                    </span>
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h3
                      className={cn(
                        "text-[13px] font-medium leading-snug",
                        earned ? "text-ink" : "text-muted",
                      )}
                    >
                      {achievement.title}
                    </h3>
                    {earned ? (
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-0.5 text-[10px] leading-none",
                          TONE_CHIP[achievement.tone],
                        )}
                      >
                        {fmtDate(earnedAt as string, "d MMM")}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {earned ? achievement.description : achievement.hint}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <GlassPanel as="section" className="mt-6" aria-labelledby="ledger-title">
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-[14px] px-4 py-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 sm:px-5 [&::-webkit-details-marker]:hidden">
            <div>
              <h2 id="ledger-title" className="text-sm font-medium text-ink">
                XP history
              </h2>
              <p className="mt-1 text-xs text-muted">
                {transactions.length} award{transactions.length === 1 ? "" : "s"}, each recorded once.
              </p>
            </div>
            <span className="text-xs text-faint transition-transform group-open:rotate-90" aria-hidden="true">
              ›
            </span>
          </summary>
          <div className="border-t border-line">
            {transactions.length === 0 ? (
              <p className="px-4 py-6 text-xs text-faint sm:px-5">
                No XP has been awarded yet.
              </p>
            ) : (
              <ol className="divide-y divide-line px-4 sm:px-5">
                {transactions.map((transaction) => {
                  const Icon = RULE_ICON[transaction.ruleId] ?? Target;
                  return (
                    <li key={transaction.id} className="flex items-center gap-3 py-3">
                      <span
                        className={cn(
                          "inline-flex size-7 shrink-0 items-center justify-center rounded-lg border",
                          RULE_TONE[transaction.ruleId] ?? RULE_TONE.task_completed,
                        )}
                      >
                        <Icon className="size-3.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium leading-snug text-ink">
                          {transaction.reason}
                        </p>
                        <p className="mt-0.5 text-[11px] text-faint">
                          {fmtDateTime(transaction.createdAt, "d MMM yyyy")}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-mint">
                        +{transaction.amount}
                      </span>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </details>
      </GlassPanel>
    </>
  );
}

function MiniStat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <p className="text-[13px] font-medium leading-none text-ink">{value}</p>
      <p className="mt-1.5 text-[11px] leading-tight text-faint">{label}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Supervisor
// ---------------------------------------------------------------------------

function TeamRecognition() {
  const state = useAppStore();
  const developers = getDevelopers(state);
  const recognition = getRecentRecognition(state, 7);
  const totalBadges = getTeamRecognitionCount(state);
  const aliveStreaks = developers.filter(
    (developer) => getStreak(state, developer.id).planningCount >= 2,
  ).length;
  const allTimeBadges = totalBadges;

  return (
    <div className="grid gap-4 xl:grid-cols-12">
      <GlassPanel as="section" className="p-4 sm:p-5 xl:col-span-8" aria-labelledby="recognition-title">
        <div className="flex items-center justify-between gap-3">
          <h2 id="recognition-title" className="text-sm font-medium text-ink">
            Recent recognition
          </h2>
          <span className="text-xs text-faint">{totalBadges} badges earned</span>
        </div>
        {recognition.length === 0 ? (
          <p className="mt-3 max-w-xl text-xs leading-relaxed text-muted">
            No badges yet. They appear here as the team delivers outcomes, plans consistently,
            and helps unblock each other.
          </p>
        ) : (
        <ul className="mt-1">
          {recognition.map((item) => {
            const badge = item.achievement;
            const person = item.user;
            if (!badge || !person) return null;
            const Icon = BADGE_ICONS[badge.icon] ?? Award;
            return (
              <li
                key={item.id}
                className="flex items-center gap-3 border-t border-line py-3 first:border-t-0"
              >
                <Avatar name={person.name} tone={person.avatarTone} size="sm" />
                <Icon
                  className={cn("hidden size-4 shrink-0 sm:block", TONE_TEXT[badge.tone])}
                  aria-hidden="true"
                />
                <p className="min-w-0 flex-1 truncate text-xs text-muted">
                  <span className="font-medium text-ink">{person.name}</span> earned{" "}
                  <span className="text-ink">{badge.title}</span>
                </p>
                <span className="shrink-0 text-[11px] text-faint">
                  {relativeTime(item.earnedAt, state.demoNow)}
                </span>
              </li>
            );
          })}
        </ul>
        )}
      </GlassPanel>

      <aside className="space-y-4 xl:col-span-4">
        <GlassPanel as="section" className="p-4 sm:p-5" aria-labelledby="team-momentum-title">
          <h2 id="team-momentum-title" className="text-sm font-medium text-ink">
            Team momentum
          </h2>
          <div className="mt-4 grid grid-cols-2 gap-5">
            <MiniStat value={`${allTimeBadges}`} label="Badges earned" />
            <MiniStat
              value={`${aliveStreaks}/${developers.length}`}
              label="Planning streaks alive"
            />
          </div>
          <p className="mt-4 border-t border-line pt-3.5 text-xs leading-relaxed text-muted">
            Individual XP totals stay private. Recognition is public; comparison is not.
          </p>
        </GlassPanel>

        <GlassPanel as="section" className="p-4 sm:p-5">
          <p className="text-xs leading-relaxed text-muted">
            Recognising consistency, ownership, and helping unblock others keeps the incentive
            aligned with the work — not with closing the most tickets.
          </p>
        </GlassPanel>
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Team achievements
// ---------------------------------------------------------------------------

function TeamAchievementsSection() {
  const state = useAppStore();
  const sprint = getActiveSprint(state);
  const progress = state.teamAchievements.map((achievement) =>
    getTeamAchievementProgress(state, achievement, sprint),
  );
  const completed = progress.filter((item) => item.done).length;

  return (
    <section className="mt-6" aria-labelledby="team-achievements-title">
      <SectionHeader
        id="team-achievements-title"
        title="Shared wins"
        description="Unlocked by the team, never by one person alone."
        action={
          <span className="text-xs text-faint">
            {completed} of {progress.length} unlocked
          </span>
        }
      />
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {progress.map(({ teamAchievement, current, target, percent, done, detail }) => (
          <article
            key={teamAchievement.id}
            className={cn(
              "flex flex-col rounded-[14px] border p-4",
              done ? "border-mint/20 bg-mint/[0.035]" : "border-line bg-surface",
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  "inline-flex size-7 items-center justify-center rounded-full border",
                  done
                    ? "border-mint/25 bg-mint/10 text-mint"
                    : "border-line text-faint",
                )}
              >
                {done ? (
                  <Award className="size-3.5" aria-hidden="true" />
                ) : (
                  <Target className="size-3.5" aria-hidden="true" />
                )}
              </span>
              <span className="text-[11px] text-faint">
                {done ? "Unlocked" : `${current}/${target}`}
              </span>
            </div>
            <h3 className="mt-3 text-[13px] font-medium leading-snug text-ink">
              {teamAchievement.title}
            </h3>
            <p className="mt-1 flex-1 text-[11.5px] leading-relaxed text-muted">{detail}</p>
            <Progress
              value={percent}
              tone={teamAchievement.tone}
              size="sm"
              className="mt-3"
              label={`${teamAchievement.title} progress`}
            />
          </article>
        ))}
      </div>
    </section>
  );
}
