import { TONE_BAR } from "@/lib/format";
import type { GoalTone } from "@/lib/types";
import { clamp, cn } from "@/lib/utils";

export function Progress({
  value,
  tone = "mint",
  className,
  trackClassName,
  label,
  size = "md",
}: {
  value: number;
  tone?: GoalTone;
  className?: string;
  trackClassName?: string;
  label?: string;
  size?: "sm" | "md" | "lg";
}) {
  const safe = clamp(Math.round(value));
  const heights = { sm: "h-1", md: "h-1.5", lg: "h-2" };
  return (
    <div
      role="progressbar"
      aria-label={label ?? "Progress"}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={safe}
      className={cn(
        "w-full overflow-hidden rounded-full bg-tint/[0.07]",
        heights[size],
        trackClassName,
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-500 ease-out",
          TONE_BAR[tone],
        )}
        style={{ width: `${safe}%` }}
      />
    </div>
  );
}

export function RingProgress({
  value,
  size = 76,
  stroke = 5,
  tone = "mint",
  children,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  tone?: GoalTone;
  children?: React.ReactNode;
  label?: string;
}) {
  const safe = clamp(value);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dash = (safe / 100) * circumference;
  const colorMap: Record<GoalTone, string> = {
    mint: "var(--color-mint)",
    sky: "var(--color-info)",
    violet: "var(--color-violet)",
    amber: "var(--color-amber)",
    coral: "var(--color-coral)",
  };
  return (
    <div
      className="relative inline-flex shrink-0 items-center justify-center"
      style={{ width: size, height: size }}
      role="img"
      aria-label={label ?? `${safe}% progress`}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--color-line)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={colorMap[tone]}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circumference - dash}`}
          className="transition-[stroke-dasharray] duration-700 ease-out"
        />
      </svg>
      <span className="absolute inset-0 flex flex-col items-center justify-center">
        {children}
      </span>
    </div>
  );
}
