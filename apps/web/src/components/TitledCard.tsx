import { type ReactNode, useId } from "react";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";

interface TitledCardProps {
  title: string;
  titleIcon?: ReactNode;
  level: 2 | 3;
  hint?: string;
  count?: number;
  actions?: readonly Action[];
  control?: ReactNode;
  footer?: ReactNode;
  flush?: boolean;
  compact?: boolean;
  children: ReactNode;
}

export function TitledCard({ title, titleIcon, level, hint, count, actions = [], control, footer, flush = false, compact = false, children }: TitledCardProps) {
  const headingId = useId();
  const titleText = (
    <CardTitle id={headingId} role="heading" aria-level={level} className="text-card-title">
      {title}
    </CardTitle>
  );
  const titleOnly = titleIcon ? (
    <div className="flex items-center gap-icon-label">
      {titleIcon}
      {titleText}
    </div>
  ) : (
    titleText
  );
  const heading =
    count === undefined ? (
      titleOnly
    ) : (
      <div className="flex items-baseline gap-card-hint">
        {titleOnly}
        <span className="text-field-label text-faint">{count}</span>
      </div>
    );
  return (
    <Card
      role="region"
      aria-labelledby={headingId}
      className={cn(
        "rounded-card",
        // No header bar, and on a phone the title keeps its small step instead of the phone's title size, so it reads
        // below the section heading as the design's small cards do.
        compact ? "gap-label max-md:[--text-card-title:var(--text-step-phone-label)]" : "pt-0",
        flush && "gap-0 pb-0",
      )}
    >
      <CardHeader
        className={cn(
          !compact && "h-card-header content-center items-center border-b [.border-b]:pb-0",
          // A hint sits under the title on a phone, and wraps there on a narrow tablet header, so the header grows to fit.
          !compact && hint && "h-auto py-card-header-y [.border-b]:pb-card-header-y",
        )}
      >
        {hint ? (
          <div className="flex flex-col gap-card-hint sm:flex-row sm:flex-wrap sm:items-center">
            {heading}
            <p className="text-field-label text-faint">{hint}</p>
          </div>
        ) : (
          heading
        )}
        {(actions.length > 0 || control) && (
          <CardAction className="row-span-1 flex items-center gap-icon-label self-center">
            {actions.length > 0 && <Actions actions={actions} />}
            {control}
          </CardAction>
        )}
      </CardHeader>
      <CardContent className={cn(flush && "px-0")}>{children}</CardContent>
      {footer}
    </Card>
  );
}
