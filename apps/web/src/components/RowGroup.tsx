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

export function RowGroup({ title, description, control, children }: RowGroupProps) {
  const headingId = useId();
  const descriptionId = useId();
  if (!title && !control && !description) return <RowsCard>{children}</RowsCard>;
  const Wrapper = title ? "section" : "div";
  const heading = title && (
    <h3 id={headingId} className="text-group-title">
      {title}
    </h3>
  );
  return (
    <Wrapper aria-labelledby={title ? headingId : undefined} aria-describedby={description ? descriptionId : undefined} className="flex flex-col gap-label">
      {description ? (
        <div className="flex flex-col gap-chips">
          {heading}
          <SectionDescription id={descriptionId}>{description}</SectionDescription>
        </div>
      ) : (
        heading
      )}
      {control}
      <RowsCard>{children}</RowsCard>
    </Wrapper>
  );
}
