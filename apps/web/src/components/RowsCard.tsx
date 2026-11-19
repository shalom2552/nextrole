import { createContext, type ReactNode } from "react";
import { Card } from "@/components/ui/card";

// True inside a `RowsCard`, so a row there sets itself in from the card's edge.
export const InRowsCard = createContext(false);

// A card whose rows run edge to edge, ruled apart: settings, fields, links.
export function RowsCard({ children }: { children: ReactNode }) {
  // `isolate`: rows raise their marks and a dragged row with z-index, which would otherwise draw over the page's sticky
  // bars as the page scrolls.
  return (
    <Card className="isolate gap-0 rounded-card py-0">
      <InRowsCard value={true}>{children}</InRowsCard>
    </Card>
  );
}
