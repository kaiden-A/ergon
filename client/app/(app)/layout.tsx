import { ThemedToaster } from "@/components/providers/ThemedToaster";
import { AppProvider } from "@/components/providers/AppProvider";
import { PwaProvider } from "@/components/providers/PwaProvider";
import { ErgonGlassScene } from "@/components/glass/ergon-scene";
import { AppShell } from "@/components/shell/AppShell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <PwaProvider />
      <ErgonGlassScene>
        <AppShell>{children}</AppShell>
        <ThemedToaster />
      </ErgonGlassScene>
    </AppProvider>
  );
}
