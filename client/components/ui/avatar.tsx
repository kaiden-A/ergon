import { AVATAR_TONE, initials } from "@/lib/format";
import type { AvatarTone } from "@/lib/types";
import { cn } from "@/lib/utils";

const SIZE: Record<string, string> = {
  xs: "size-5 text-[9px]",
  sm: "size-7 text-[10px]",
  md: "size-9 text-[11px]",
  lg: "size-12 text-sm",
  xl: "size-20 text-2xl",
  "2xl": "size-28 text-4xl",
};

export function Avatar({
  name,
  tone = "slate",
  size = "md",
  className,
  title,
}: {
  name: string;
  tone?: AvatarTone;
  size?: keyof typeof SIZE;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title ?? name}
      aria-hidden={title ? undefined : true}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold tracking-[-0.02em]",
        AVATAR_TONE[tone],
        SIZE[size],
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

export function AvatarStack({
  people,
  size = "sm",
  max = 4,
  className,
}: {
  people: { name: string; tone?: AvatarTone }[];
  size?: keyof typeof SIZE;
  max?: number;
  className?: string;
}) {
  const shown = people.slice(0, max);
  const rest = people.length - shown.length;
  return (
    <div className={cn("flex items-center", className)}>
      {shown.map((person, index) => (
        <Avatar
          key={`${person.name}_${index}`}
          name={person.name}
          tone={person.tone}
          size={size}
          className="-ml-1.5 border-2 border-surface first:ml-0"
        />
      ))}
      {rest > 0 ? (
        <span className="z-10 -ml-1.5 inline-flex size-7 items-center justify-center rounded-full border-2 border-surface bg-hover font-mono text-[10px] text-muted">
          +{rest}
        </span>
      ) : null}
    </div>
  );
}
