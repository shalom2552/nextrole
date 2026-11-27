import type { LucideIcon } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface TitledCardProps {
  title: string;
  icon?: LucideIcon;
  count?: number;
  control?: ReactNode;
  lead?: ReactNode;
  flush?: boolean;
  children?: ReactNode;
}

export function TitledCard({ title, icon: Icon, count, control, lead, flush = false, children }: TitledCardProps) {
  const headingId = useId();
  const titleText = (
    <CardTitle id={headingId} role="heading" aria-level={2} className="min-w-0 truncate text-card-title">
      {title}
    </CardTitle>
  );
  return (
    <Card role="region" aria-labelledby={headingId} className={cn("rounded-card pt-0", flush && "gap-0 pb-0")}>
      <CardHeader className={cn("flex h-card-header items-center justify-between gap-buttons [.border-b]:pb-0", children && "border-b")}>
        <div className="flex min-w-0 items-center gap-icon-label">
          {lead}
          {Icon && <Icon aria-hidden className="size-icon shrink-0 text-faint" />}
          {count === undefined ? (
            titleText
          ) : (
            <div className="flex min-w-0 items-baseline gap-card-hint">
              {titleText}
              <span className="text-field-label text-faint">{count}</span>
            </div>
          )}
        </div>
        {control}
      </CardHeader>
      {children && <CardContent className={cn(flush && "px-0")}>{children}</CardContent>}
    </Card>
  );
}
