"use client";

import { useEffect, useState } from "react";
import { ApiError, apiFetch, goToLogin } from "@/lib/api-client";
import {
  readActiveTeamId,
  useAppStore,
  type ServerSnapshot,
} from "@/lib/store";
import { BrandMark } from "@/components/shell/Brand";

function BootScreen() {
  return (
    <div className="app-canvas flex min-h-screen flex-col items-center justify-center px-6">
      <div className="animate-rise flex flex-col items-center text-center">
        <BrandMark size={48} />
        <p className="mt-5 font-mono text-sm font-semibold tracking-[0.28em] text-ink">
          ERGON
        </p>
        <p className="mt-2 max-w-xs font-serif text-xl leading-snug text-muted">
          Define the destination. Own the journey.
        </p>
        <div className="mt-8 h-1 w-32 overflow-hidden rounded-full bg-tint/[0.07]">
          <div className="animate-shimmer h-full w-full" />
        </div>
        <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.16em] text-faint">
          Opening your workspace
        </p>
      </div>
    </div>
  );
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="app-canvas flex min-h-screen flex-col items-center justify-center px-6">
      <div className="flex max-w-md flex-col items-center text-center">
        <BrandMark size={44} />
        <p className="mt-5 font-mono text-xs font-semibold tracking-[0.28em] text-ink">ERGON</p>
        <h1 className="serif-accent mt-4 text-3xl leading-tight text-ink">
          The workspace didn&apos;t open.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted" role="alert">
          {message}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-6 inline-flex h-10 items-center justify-center rounded-full bg-mint px-5 text-sm font-semibold text-accent-contrast transition-transform hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint/60"
        >
          Try again
        </button>
      </div>
    </div>
  );
}

async function fetchBootstrap(): Promise<ServerSnapshot> {
  const savedTeam = readActiveTeamId();
  const query = savedTeam ? `?teamId=${encodeURIComponent(savedTeam)}` : "";
  return apiFetch<ServerSnapshot>(`/api/bootstrap${query}`, { redirectOn401: false });
}

function errorMessage(caught: unknown): string {
  if (caught instanceof ApiError && (caught.status === 0 || caught.status >= 500)) {
    return "Could not reach the ERGON API. Make sure the FastAPI server is running on port 8000, then try again.";
  }
  if (caught instanceof Error) return caught.message;
  return "Could not open your workspace.";
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const snapshot = await fetchBootstrap();
        if (!active) return;
        useAppStore.getState().hydrateFromServer(snapshot);
        useAppStore.getState().setHydrated(true);
        setReady(true);
      } catch (caught) {
        if (!active) return;
        if (caught instanceof ApiError && caught.status === 401) {
          goToLogin();
          return;
        }
        setError(errorMessage(caught));
      }
    })();
    return () => {
      active = false;
    };
  }, [attempt]);

  if (error) {
    return (
      <LoadError
        message={error}
        onRetry={() => {
          setError(null);
          setAttempt((value) => value + 1);
        }}
      />
    );
  }
  if (!ready) return <BootScreen />;
  return <>{children}</>;
}
