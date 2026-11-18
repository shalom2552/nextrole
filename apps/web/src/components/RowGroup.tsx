import { type ReactNode, useId } from "react";
import { RowsCard } from "./RowsCard";

interface RowGroupProps {
  title?: string;
  // What picks the rows the card shows (record type tabs, a search), in the title's place above the card.
  control?: ReactNode;
  children: ReactNode;
}

// The title sits above the card, quiet, so the rows' own names stay the loudest text in it. A section's only group goes
// untitled, as the section's title already names it.
export function RowGroup({ title, control, children }: RowGroupProps) {
  const headingId = useId();
  if (!title && !control) return <RowsCard>{children}</RowsCard>;
  const Wrapper = title ? "section" : "div";
  return (
    <Wrapper aria-labelledby={title ? headingId : undefined} className="flex flex-col gap-label">
      {title && (
        <h3 id={headingId} className="px-card text-field-label text-muted-foreground">
          {title}
        </h3>
      )}
      {control}
      <RowsCard>{children}</RowsCard>
    </Wrapper>
  );
}
