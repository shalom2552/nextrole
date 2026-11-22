import { createContext, type ReactNode } from "react";
import { Card } from "@/components/ui/card";

export const InRowsCard = createContext(false);

export function RowsCard({ children }: { children: ReactNode }) {
  return (
    <Card className="isolate gap-0 rounded-card py-0">
      <InRowsCard value={true}>{children}</InRowsCard>
    </Card>
  );
}
