import { type ReactNode, useId } from "react";
import { SectionDescription } from "./page-parts";
import { RowsCard } from "./RowsCard";

interface RowGroupProps {
  id?: string;
  title?: string;
  description?: string;
  control?: ReactNode;
  count?: number;
  danger?: boolean;
  children: ReactNode;
}

export function RowGroup({ id, title, description, control, count, danger, children }: RowGroupProps) {
  const headingId = useId();
  const descriptionId = useId();
  if (!title && !control && !description) return <RowsCard danger={danger}>{children}</RowsCard>;
  const Wrapper = title ? "section" : "div";
  const heading = title && (
    <h3 id={headingId} className="flex items-center gap-group-gap text-group-title">
      {title}
      {count !== undefined && (
        <>
          {" "}
          <span className="text-count text-faint tabular-nums">{count}</span>
        </>
      )}
    </h3>
  );
  return (
    <Wrapper id={id} aria-labelledby={title ? headingId : undefined} aria-describedby={description ? descriptionId : undefined}>
      <div className="flex flex-col gap-label">
        {description ? (
          <div className="flex flex-col gap-chips">
            {heading}
            <SectionDescription id={descriptionId}>{description}</SectionDescription>
          </div>
        ) : (
          heading
        )}
        {control}
      </div>
      <div className="pt-label">
        <RowsCard danger={danger}>{children}</RowsCard>
      </div>
    </Wrapper>
  );
}
