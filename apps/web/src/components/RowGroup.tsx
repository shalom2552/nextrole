import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
import { type ReactNode, useId, useRef, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { SectionDescription } from "./Page";
import { RowsCard } from "./RowsCard";

interface RowGroupProps {
  title?: string;
  description?: string;
  control?: ReactNode;
  foldCount?: number;
  children: ReactNode;
}

export function RowGroup({ title, description, control, foldCount, children }: RowGroupProps) {
  const headingId = useId();
  const descriptionId = useId();
  const [open, setOpen] = useState(true);
  const trigger = useRef<HTMLButtonElement>(null);
  const fold = foldCount !== undefined;
  if (!title && !control && !description) return <RowsCard>{children}</RowsCard>;
  const Wrapper = title ? "section" : "div";
  const Chevron = open ? ChevronDownIcon : ChevronRightIcon;
  const heading = title && (
    <h3 id={headingId} className="text-group-title">
      {fold ? (
        <CollapsibleTrigger ref={trigger} className="-ms-button-x flex items-center gap-group-gap rounded-item px-button-x text-left">
          {title}
          <span className="text-count text-faint tabular-nums">{foldCount}</span>
          <Chevron aria-hidden className="size-icon text-faint" />
        </CollapsibleTrigger>
      ) : (
        title
      )}
    </h3>
  );
  const rows = <RowsCard>{children}</RowsCard>;
  const group = (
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
      {fold ? <CollapsibleContent>{rows}</CollapsibleContent> : rows}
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
