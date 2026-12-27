import Link from "next/link";
import { cn } from "@/lib/utils";

export function BrandMark({
  size = 32,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#B8F2CC] to-[#8DE2B0] text-[#07130D] shadow-[0_10px_28px_-12px_rgba(141,226,176,0.6)] ring-1 ring-inset ring-tint/25",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 32 32" width={size * 0.72} height={size * 0.72} fill="none">
        <path
          d="M8.5 9.5h11.2M8.5 16h8.8M8.5 22.5h11.2"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <circle cx="22.5" cy="16" r="2" fill="currentColor" />
        <path
          d="M24.8 13.7 27 11.5M24.8 18.3 27 20.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.7"
        />
      </svg>
    </span>
  );
}

export function Brand({
  compact,
  href = "/",
  onClick,
}: {
  compact?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
      aria-label="ERGON home"
    >
      <BrandMark />
      <span className="flex flex-col">
        <span className="font-mono text-[13px] font-semibold leading-none tracking-[0.24em] text-ink">
          ERGON
        </span>
        {compact ? null : (
          <span className="mt-1 font-mono text-[8.5px] uppercase leading-none tracking-[0.16em] text-faint">
            Own the journey
          </span>
        )}
      </span>
    </Link>
  );
}
