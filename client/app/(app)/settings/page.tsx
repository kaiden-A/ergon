import { Suspense } from "react";
import { PageFallback } from "@/components/common/PageFallback";
import { SettingsView } from "@/components/settings/SettingsView";

export default function SettingsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <SettingsView />
    </Suspense>
  );
}
