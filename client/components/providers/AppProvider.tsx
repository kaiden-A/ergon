"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "@/components/shell/Brand";
import { useAppStore } from "@/lib/store";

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

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const finish = () => {
      useAppStore.getState().setHydrated(true);
      setReady(true);
    };
    if (useAppStore.persist.hasHydrated()) {
      finish();
      return;
    }
    const unsubscribe = useAppStore.persist.onFinishHydration(() => {
      finish();
    });
    void useAppStore.persist.rehydrate();
    return unsubscribe;
  }, []);

  if (!ready) return <BootScreen />;
  return <>{children}</>;
}
