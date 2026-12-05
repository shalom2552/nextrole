import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { useMarkBulkBarShown } from "./open-sheets";

export function BottomBar({ className, ...props }: ComponentProps<"div">) {
  useMarkBulkBarShown(true);
  return <div data-bottom-bar="" className={cn("fixed z-30 flex w-max items-center rounded-menu bg-popover px-bulk-bar-x py-bulk-bar-y text-body text-popover-foreground shadow-lg", className)} {...props} />;
}
