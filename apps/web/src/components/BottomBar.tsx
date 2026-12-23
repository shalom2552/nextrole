import { type ComponentProps, useCallback } from "react";
import type { Exit } from "@/hooks/use-exit";
import { cn } from "@/lib/utils";
import { useMarkBottomBarShown } from "./open-sheets";

export function BottomBar({ exit, barRef, className, ...props }: ComponentProps<"div"> & { exit: Exit<unknown>; barRef?: (node: HTMLDivElement | null) => void }) {
  useMarkBottomBarShown(exit.shown);
  const exitRef = exit.props.ref;
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      exitRef(node);
      barRef?.(node);
    },
    [exitRef, barRef],
  );
  if (exit.value === null) return null;
  return (
    <div
      data-bottom-bar=""
      className={cn("fixed z-30 flex w-max items-center rounded-menu bg-popover px-bottom-bar-x py-bottom-bar-y text-body text-popover-foreground shadow-lg", className)}
      {...props}
      {...exit.props}
      ref={setRef}
    />
  );
}
