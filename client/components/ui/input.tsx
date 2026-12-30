"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export const inputClass =
  "h-9 w-full rounded-[11px] border border-line bg-tint/[0.045] px-3 text-[13px] text-ink placeholder:text-faint transition-[border-color,box-shadow,background-color] duration-150 hover:border-line-strong focus:border-mint/50 focus:bg-tint/[0.065] focus:outline-none focus:ring-2 focus:ring-mint/20 disabled:cursor-not-allowed disabled:opacity-50";

export const textareaClass =
  "min-h-24 w-full resize-y rounded-[11px] border border-line bg-tint/[0.045] px-3 py-2.5 text-[13px] leading-relaxed text-ink placeholder:text-faint transition-[border-color,box-shadow,background-color] duration-150 hover:border-line-strong focus:border-mint/50 focus:bg-tint/[0.065] focus:outline-none focus:ring-2 focus:ring-mint/20 disabled:cursor-not-allowed disabled:opacity-50";

export const selectClass =
  "h-9 w-full appearance-none rounded-[11px] border border-line bg-tint/[0.045] px-3 pr-8 text-[13px] text-ink transition-[border-color,box-shadow,background-color] duration-150 hover:border-line-strong focus:border-mint/50 focus:bg-tint/[0.065] focus:outline-none focus:ring-2 focus:ring-mint/20 disabled:cursor-not-allowed disabled:opacity-50";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(function Input({ className, ...props }, ref) {
  return <input ref={ref} className={cn(inputClass, className)} {...props} />;
});

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(textareaClass, className)} {...props} />;
});

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(function Select({ className, children, ...props }, ref) {
  return (
    <span className="relative block">
      <select ref={ref} className={cn(selectClass, className)} {...props}>
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 12 12"
        className="pointer-events-none absolute right-3 top-1/2 size-3 -translate-y-1/2 text-muted"
      >
        <path
          d="M2.5 4.5 6 8l3.5-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
});

export function Field({
  label,
  htmlFor,
  hint,
  error,
  children,
  className,
  optional,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
  optional?: boolean;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label
          htmlFor={htmlFor}
          className="text-xs font-medium text-ink"
        >
          {label}
        </label>
        {optional ? (
          <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
            Optional
          </span>
        ) : null}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-coral">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs leading-relaxed text-faint">{hint}</p>
      ) : null}
    </div>
  );
}
