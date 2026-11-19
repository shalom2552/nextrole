import { type ReactNode, useId } from "react";
import { SectionDescription } from "./Page";
import { RowsCard } from "./RowsCard";

interface RowGroupProps {
  title?: string;
  description?: string;
  // What picks the rows the card shows (record type tabs, a search), in the title's place above the card.
  control?: ReactNode;
  children: ReactNode;
}

// The title sits above the card, quiet, so the rows' own names stay the loudest text in it. A section's only group goes
// untitled, as the section's title already names it.
export function RowGroup({ title, description, control, children }: RowGroupProps) {
  const headingId = useId();
  const descriptionId = useId();
  if (!title && !control && !description) return <RowsCard>{children}</RowsCard>;
  const Wrapper = title ? "section" : "div";
  const heading = title && (
    <h3 id={headingId} className="px-card-text text-field-label text-faint">
      {title}
    </h3>
  );
  return (
    <Wrapper aria-labelledby={title ? headingId : undefined} aria-describedby={description ? descriptionId : undefined} className="flex flex-col gap-label">
      {description ? (
        <div className="flex flex-col gap-chips">
          {heading}
          <SectionDescription id={descriptionId} className="px-card-text">
            {description}
          </SectionDescription>
        </div>
      ) : (
        heading
      )}
      {control}
      <RowsCard>{children}</RowsCard>
    </Wrapper>
  );
}
