import { createContext, type ReactNode } from "react";
import { Card } from "@/components/ui/card";

export const InRowsCard = createContext(false);

export function RowsCard({ danger = false, children }: { danger?: boolean; children: ReactNode }) {
  return (
    <Card data-danger={danger || undefined} className="isolate gap-0 rounded-card py-0">
      <InRowsCard value={true}>{children}</InRowsCard>
    </Card>
  );
}
