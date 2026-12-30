"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { GlassPanel } from "@/components/glass/glass-panel";
import { BrandMark } from "@/components/shell/Brand";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

function LoginCard() {
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const error = params.get("error");
  const loginHref = `/api/auth/login?next=${encodeURIComponent(next)}`;
  const signupHref = `/api/auth/signup?next=${encodeURIComponent(next)}`;

  return (
    <GlassPanel className="w-full max-w-[460px] px-7 py-9 sm:px-10 sm:py-11">
      <div className="flex items-center gap-3">
        <BrandMark size={44} />
        <div>
          <p className="font-mono text-[13px] font-semibold leading-none tracking-[0.28em] text-ink">
            ERGON
          </p>
          <p className="mt-1.5 font-mono text-[9px] uppercase leading-none tracking-[0.16em] text-faint">
            Own the journey
          </p>
        </div>
      </div>

      <h1 className="serif-accent mt-8 text-[32px] leading-[1.06] text-ink">
        Define the destination.
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        Sign in with Elysiaa SSO to open your workspace. ERGON never sees or
        stores your password.
      </p>

      {error ? (
        <p
          role="alert"
          className="mt-6 rounded-xl border border-coral/25 bg-coral/[0.06] px-3.5 py-3 text-xs leading-relaxed text-coral"
        >
          {error}
        </p>
      ) : null}

      <div className="mt-8 flex flex-col gap-2.5">
        <a
          href={loginHref}
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-mint px-5 text-sm font-semibold text-accent-contrast shadow-[0_10px_28px_-14px_rgba(141,226,176,0.8)] transition-transform hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60 focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        >
          Continue with Elysiaa SSO
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
        <form method="post" action={signupHref}>
          <button
            type="submit"
            className="inline-flex h-11 w-full items-center justify-center rounded-full border border-line bg-tint/[0.04] px-5 text-sm font-medium text-ink transition-colors hover:border-line-strong hover:bg-tint/[0.07] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
          >
            New to ERGON? Create an account
          </button>
        </form>
      </div>

      <div className="mt-8 flex items-start gap-2 border-t border-line pt-5 text-[11px] leading-relaxed text-faint">
        <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-mint" aria-hidden="true" />
        <p>
          Accounts and sign-in are handled by Elysiaa SSO. ERGON keeps only a
          local session and your team roles.
        </p>
      </div>
    </GlassPanel>
  );
}

function LoginFallback() {
  return (
    <GlassPanel className="w-full max-w-[460px] px-7 py-9 sm:px-10 sm:py-11">
      <div className="flex items-center gap-3">
        <BrandMark size={44} />
        <p className="font-mono text-[13px] font-semibold leading-none tracking-[0.28em] text-ink">
          ERGON
        </p>
      </div>
      <div className="mt-8 h-9 w-3/4 animate-pulse rounded-lg bg-tint/[0.06]" />
      <div className="mt-8 h-11 w-full animate-pulse rounded-full bg-tint/[0.06]" />
    </GlassPanel>
  );
}

export default function LoginPage() {
  return (
    <main className="app-canvas relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-gradient-to-b from-mint/[0.07] to-transparent" aria-hidden="true" />
      <div className="relative flex w-full flex-col items-center">
        <Suspense fallback={<LoginFallback />}>
          <LoginCard />
        </Suspense>
        <p className="mt-6 max-w-sm text-center text-[11px] leading-relaxed text-faint">
          Define the destination. Own the journey. Deliver together.
        </p>
      </div>
    </main>
  );
}
