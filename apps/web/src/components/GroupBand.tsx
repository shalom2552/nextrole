import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { ColorDot } from "../option-lists/OptionBadge";

export const bandFill = "h-table-head bg-panel-tint";

export function GroupBand({ className, ...props }: ComponentProps<"div">) {
  return <div {...props} className={cn("flex items-center gap-group-gap border-b", bandFill, className)} />;
}

export function groupName(id: string) {
  return `${id}-label ${id}-count`;
}

export function GroupName({ id, label, count, color }: { id: string; label: string; count: number; color: string | undefined }) {
  return (
    <>
      {color !== undefined && <ColorDot hex={color} className="size-group-dot" />}
      <span id={`${id}-label`} className="truncate text-group">
        {label}
      </span>
      <span id={`${id}-count`} className="shrink-0 text-count text-faint tabular-nums">
        {count}
      </span>
    </>
  );
}
