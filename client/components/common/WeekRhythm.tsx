import { eachDay, fmtDate } from "@/lib/format";
import type { ReviewOutcome } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface WeekRhythmItem {
  date: string;
  title?: string;
  completed?: boolean;
  outcome?: ReviewOutcome;
}

export function WeekRhythm({
  start,
  end,
  items,
  today,
  compact,
  className,
}: {
  start: string;
  end: string;
  items: WeekRhythmItem[];
  today?: string;
  compact?: boolean;
  className?: string;
}) {
  const days = eachDay(start, end);
  return (
    <div
      className={cn("grid gap-1.5", className)}
      style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
      aria-label="Weekly rhythm"
    >
      {days.map((day) => {
        const dayItems = items.filter((item) => item.date === day);
        const isToday = today === day;
        const completed = dayItems.filter((item) => item.completed).length;
        const partial = dayItems.filter((item) => item.outcome === "partial").length;
        const missed = dayItems.filter((item) => item.outcome === "not_completed").length;
        const pending = dayItems.length - completed - partial - missed;
        return (
          <div
            key={day}
            className={cn(
              "rounded-xl border px-1.5 py-2 sm:px-2",
              isToday
                ? "border-mint/30 bg-mint/[0.055]"
                : "border-line bg-tint/[0.03]",
            )}
            aria-label={`${fmtDate(day, "EEEE d MMMM")}: ${dayItems.length} commitment${dayItems.length === 1 ? "" : "s"}${isToday ? ", today" : ""}`}
          >
            <div className="flex items-baseline justify-between gap-1">
              <span
                className={cn(
                  "font-mono text-[9px] uppercase tracking-[0.1em]",
                  isToday ? "text-mint" : "text-faint",
                )}
              >
                {fmtDate(day, "EEE")}
              </span>
              <span
                className={cn(
                  "font-mono text-[10px] tabular-nums",
                  isToday ? "text-ink" : "text-muted",
                )}
              >
                {fmtDate(day, "d")}
              </span>
            </div>
            {compact ? null : (
              <div className="mt-2 flex min-h-1.5 gap-1" aria-hidden="true">
                {dayItems.length === 0 ? (
                  <span className="h-1.5 flex-1 rounded-full bg-tint/[0.06]" />
                ) : (
                  <>
                    {Array.from({ length: completed }).map((_, index) => (
                      <span
                        key={`c_${index}`}
                        className="h-1.5 flex-1 rounded-full bg-mint"
                      />
                    ))}
                    {Array.from({ length: partial }).map((_, index) => (
                      <span
                        key={`p_${index}`}
                        className="h-1.5 flex-1 rounded-full bg-amber"
                      />
                    ))}
                    {Array.from({ length: missed }).map((_, index) => (
                      <span
                        key={`m_${index}`}
                        className="h-1.5 flex-1 rounded-full bg-coral"
                      />
                    ))}
                    {Array.from({ length: pending }).map((_, index) => (
                      <span
                        key={`u_${index}`}
                        className="h-1.5 flex-1 rounded-full bg-tint/[0.16]"
                      />
                    ))}
                  </>
                )}
              </div>
            )}
            {compact ? null : (
              <p className="mt-1.5 hidden truncate font-mono text-[9px] leading-none text-faint sm:block">
                {dayItems.length === 0
                  ? "Open"
                  : dayItems.every((item) => item.outcome || item.completed)
                    ? `${completed}/${dayItems.length} done`
                    : `${dayItems.length} planned`}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
