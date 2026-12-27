import { Suspense } from "react";
import { ApprovalsView } from "@/components/approvals/ApprovalsView";
import { PageFallback } from "@/components/common/PageFallback";

export default function ApprovalsPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <ApprovalsView />
    </Suspense>
  );
}
