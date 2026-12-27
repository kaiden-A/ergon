import { Suspense } from "react";
import { BoardView } from "@/components/board/BoardView";
import { PageFallback } from "@/components/common/PageFallback";

export default function BoardPage() {
  return (
    <Suspense fallback={<PageFallback />}>
      <BoardView />
    </Suspense>
  );
}
