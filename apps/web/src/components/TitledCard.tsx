import { type ReactNode, useId } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TitledCardProps {
  title: string;
  count?: number;
  control?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}

export function TitledCard({ title, count, control, flush = false, children }: TitledCardProps) {
  const headingId = useId();
  const titleText = (
    <CardTitle id={headingId} role="heading" aria-level={2} className="text-card-title">
      {title}
    </CardTitle>
  );
  return (
    <Card role="region" aria-labelledby={headingId} className={cn("rounded-card pt-0", flush && "gap-0 pb-0")}>
      <CardHeader className="flex h-card-header items-center justify-between gap-buttons border-b [.border-b]:pb-0">
        {count === undefined ? (
          titleText
        ) : (
          <div className="flex items-baseline gap-card-hint">
            {titleText}
            <span className="text-field-label text-faint">{count}</span>
          </div>
        )}
        {control}
      </CardHeader>
      <CardContent className={cn(flush && "px-0")}>{children}</CardContent>
    </Card>
  );
}
