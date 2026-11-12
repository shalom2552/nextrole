import { type ReactNode, useId } from "react";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { type Action, Actions } from "./Actions";

interface TitledCardProps {
  title: string;
  // The heading level in the page's outline.
  level: 2 | 3;
  actions?: readonly Action[];
  // Under the content, usually a `CardSaveFooter`.
  footer?: ReactNode;
  children: ReactNode;
}

// A card with its title (and actions) in a header bar ruled off from the content. Every titled card is one, so titles
// look the same everywhere. The card is a region named by its title.
export function TitledCard({ title, level, actions = [], footer, children }: TitledCardProps) {
  const headingId = useId();
  return (
    <Card role="region" aria-labelledby={headingId} className="pt-0">
      <CardHeader className="h-card-header content-center items-center border-b [.border-b]:pb-0">
        <CardTitle id={headingId} role="heading" aria-level={level} className="text-card-title">
          {title}
        </CardTitle>
        {actions.length > 0 && (
          <CardAction className="row-span-1 self-center">
            <Actions actions={actions} />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>{children}</CardContent>
      {footer}
    </Card>
  );
}
