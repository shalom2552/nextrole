import { copy } from "@nextrole/shared";
import type { ReactNode } from "react";
import { SkeletonLines } from "../components/SkeletonLines";
import { cn } from "@/lib/utils";
import { useLandedHeight } from "./landed";

export function WidgetLoadingBox({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div style={{ height: useLandedHeight() }} className={cn("flex flex-col overflow-hidden", className)}>
      {children}
    </div>
  );
}

export function WidgetLoading({ show }: { show: number }) {
  return (
    <WidgetLoadingBox>
      <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col">
        {Array.from({ length: show }, (_, at) => at).map((row) => (
          <div key={row} className="flex min-h-linked-row-min flex-col justify-center border-b px-card py-linked-row-y last:border-b-0">
            <SkeletonLines />
          </div>
        ))}
      </div>
    </WidgetLoadingBox>
  );
}
