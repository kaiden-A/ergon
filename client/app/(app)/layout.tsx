import { ThemedToaster } from "@/components/providers/ThemedToaster";
import { AppProvider } from "@/components/providers/AppProvider";
import { AppShell } from "@/components/shell/AppShell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <AppProvider>
      <AppShell>{children}</AppShell>
      <ThemedToaster />
    </AppProvider>
  );
}
