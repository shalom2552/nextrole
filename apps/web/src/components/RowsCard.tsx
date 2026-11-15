import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

// A card whose rows run edge to edge, ruled apart: settings, fields, links.
export function RowsCard({ children }: { children: ReactNode }) {
  return <Card className="gap-0 rounded-card py-0">{children}</Card>;
}
