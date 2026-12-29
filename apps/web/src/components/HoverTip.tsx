import type { ReactElement, ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { canHover } from "@/lib/can-hover";

export function HoverTip({ tip, side, children }: { tip: ReactNode; side?: "top" | "right" | "bottom" | "left"; children: ReactElement }) {
  if (!canHover()) return children;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side}>{tip}</TooltipContent>
    </Tooltip>
  );
}
