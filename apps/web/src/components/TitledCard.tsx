import { type ReactNode, useId } from "react";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";

interface TitledCardProps {
  title: string;
  // The heading level in the page's outline.
  level: 2 | 3;
  hint?: string;
  actions?: readonly Action[];
  // A control of the card's own in the header, after the actions (a switch).
  control?: ReactNode;
  // Under the content, usually a `CardSaveFooter`.
  footer?: ReactNode;
  // Content runs to the card's edges and right under the header (rows that rule themselves apart).
  flush?: boolean;
  children: ReactNode;
}

// A card with its title (and actions) in a header bar ruled off from the content. Every titled card is one, so titles
// look the same everywhere. The card is a region named by its title.
export function TitledCard({ title, level, hint, actions = [], control, footer, flush = false, children }: TitledCardProps) {
  const headingId = useId();
  const heading = (
    <CardTitle id={headingId} role="heading" aria-level={level} className="text-card-title">
      {title}
    </CardTitle>
  );
  return (
    <Card role="region" aria-labelledby={headingId} className={cn("rounded-card pt-0", flush && "gap-0 pb-0")}>
      <CardHeader
        className={cn(
          "h-card-header content-center items-center border-b [.border-b]:pb-0",
          // A hint wraps under the title when the header is narrow, so the header grows to fit.
          hint && "h-auto py-card-header-y [.border-b]:pb-card-header-y",
        )}
      >
        {hint ? (
          <div className="flex flex-wrap items-center gap-card-hint">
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
