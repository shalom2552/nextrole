import type { LucideIcon } from "lucide-react";
import { isValidElement, type ReactElement, type ReactNode, type Ref, useId } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { colorStyle } from "../option-lists/OptionBadge";

interface TitledCardProps {
  title: string;
  icon?: LucideIcon | ReactElement;
  count?: number;
  hint?: ReactNode;
  control?: ReactNode;
  controlId?: string;
  heading?: ReactNode;
  tint?: string;
  flush?: boolean;
  fill?: boolean;
  children?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

export function TitledCard({ title, icon: Icon, count, hint, control, controlId, heading, tint, flush = false, fill = false, children, ref }: TitledCardProps) {
  const headingId = useId();
  const titleText = (
    <CardTitle id={headingId} role="heading" aria-level={2} title={title} className={cn("min-w-0 truncate text-card-title", heading !== undefined && "sr-only")}>
      {title}
    </CardTitle>
  );
  return (
    <Card
      ref={ref}
      role="region"
      aria-labelledby={headingId}
      data-tint={tint === undefined ? undefined : ""}
      style={tint === undefined ? undefined : colorStyle(tint)}
      className={cn("rounded-card pt-0", (flush || !children) && "gap-0 pb-0")}
    >
      <CardHeader className={cn("flex h-card-header shrink-0 items-center justify-between gap-buttons", children && "border-b")}>
        <Lead
          htmlFor={controlId}
          className={cn("flex min-w-0 items-center gap-icon-label", (heading !== undefined || controlId !== undefined) && "flex-1", controlId !== undefined && "self-stretch cursor-pointer")}
        >
          {isValidElement(Icon) ? Icon : Icon && <Icon aria-hidden data-slot="card-icon" className="size-icon shrink-0 text-faint" />}
          {count === undefined && hint === undefined ? (
            titleText
          ) : (
            <div className="flex min-w-0 items-baseline gap-card-hint">
              {titleText}
              {count !== undefined && <span className="text-field-label text-faint tabular-nums">{count}</span>}
              {hint}
            </div>
          )}
          {heading}
        </Lead>
        {control}
      </CardHeader>
      {children && <CardContent className={cn(flush && "px-0", fill && "flex min-h-0 flex-1 flex-col")}>{children}</CardContent>}
    </Card>
  );
}

function Lead({ htmlFor, className, children }: { htmlFor: string | undefined; className: string; children: ReactNode }) {
  return htmlFor === undefined ? (
    <div className={className}>{children}</div>
  ) : (
    <label htmlFor={htmlFor} className={className}>
      {children}
    </label>
  );
}
