import { type ReactNode, useId, useRef, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { FoldButton } from "./FoldButton";
import { SectionDescription } from "./page-parts";
import { RowsCard } from "./RowsCard";

interface RowGroupProps {
  id?: string;
  title?: string;
  description?: string;
  control?: ReactNode;
  foldCount?: number;
  danger?: boolean;
  children: ReactNode;
}

export function RowGroup({ id, title, description, control, foldCount, danger, children }: RowGroupProps) {
  const headingId = useId();
  const descriptionId = useId();
  const contentId = useId();
  const [open, setOpen] = useState(true);
  const trigger = useRef<HTMLButtonElement>(null);
  const fold = foldCount !== undefined;
  if (!title && !control && !description) return <RowsCard danger={danger}>{children}</RowsCard>;
  const Wrapper = title ? "section" : "div";
  const heading = title && (
    <h3 id={headingId} className="text-group-title">
      {fold ? (
        <CollapsibleTrigger asChild>
          <FoldButton ref={trigger} open={open} controls={contentId}>
            {title}
            <span className="text-count text-faint">{foldCount}</span>
          </FoldButton>
        </CollapsibleTrigger>
      ) : (
        title
      )}
    </h3>
  );
  const rows = (
    <div className="pt-label">
      <RowsCard danger={danger}>{children}</RowsCard>
    </div>
  );
  const group = (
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
      {fold ? <CollapsibleContent id={contentId}>{rows}</CollapsibleContent> : rows}
    </Wrapper>
  );
  if (!fold) return group;
  return (
    <Collapsible
      asChild
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) trigger.current?.focus();
      }}
    >
      {group}
    </Collapsible>
  );
}
