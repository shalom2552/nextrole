import { type ReactNode, useId } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { SectionDescription } from "./Page";

interface TitledCardProps {
  title: string;
  description?: string;
  count?: number;
  // A control at the header's end, as a panel section's "+".
  control?: ReactNode;
  flush?: boolean;
  children: ReactNode;
}

// A record's own content as a card with a header bar (an Organization's Applications, an Application's Stage history).
// Config pages group their rows with `RowGroup` instead, its title above the card.
export function TitledCard({ title, description, count, control, flush = false, children }: TitledCardProps) {
  const headingId = useId();
  const descriptionId = useId();
  const titleText = (
    <CardTitle id={headingId} role="heading" aria-level={2} className="text-card-title">
      {title}
    </CardTitle>
  );
  return (
    <Card role="region" aria-labelledby={headingId} aria-describedby={description ? descriptionId : undefined} className={cn("rounded-card pt-0", flush && "gap-0 pb-0")}>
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
      {/* Under the header bar, not in it, so the bar keeps one height and a long description wraps freely. */}
      {description && (
        <SectionDescription id={descriptionId} className={cn("px-card", flush && "py-card")}>
          {description}
        </SectionDescription>
      )}
      <CardContent className={cn(flush && "px-0")}>{children}</CardContent>
    </Card>
  );
}
