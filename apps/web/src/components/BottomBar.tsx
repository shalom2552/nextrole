import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import { useMarkBottomBarShown } from "./open-sheets";

export function BottomBar({ className, ...props }: ComponentProps<"div">) {
  useMarkBottomBarShown();
  return <div data-bottom-bar="" className={cn("fixed z-30 flex w-max items-center rounded-menu bg-popover px-bottom-bar-x py-bottom-bar-y text-body text-popover-foreground shadow-lg", className)} {...props} />;
}
