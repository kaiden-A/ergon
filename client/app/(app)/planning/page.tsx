import { Suspense } from "react";
import { PageFallback } from "@/components/common/PageFallback";
import { PlanningView } from "@/components/planning/PlanningView";

export default function PlanningPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <PlanningView />
    </Suspense>
  );
}
