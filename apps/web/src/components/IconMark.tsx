import type { LucideIcon } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface IconMarkProps {
  label: string;
  tip?: string;
  icon: LucideIcon;
  className?: string;
}

// A faint icon that marks a state (built-in, shown in table): named for screen readers, its tip on hover.
export function IconMark({ label, tip = label, icon: Icon, className }: IconMarkProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span role="img" aria-label={label} className={cn("inline-flex shrink-0 items-center justify-center text-faint", className)}>
          <Icon aria-hidden className="size-icon" />
        </span>
      </TooltipTrigger>
      <TooltipContent>{tip}</TooltipContent>
    </Tooltip>
  );
}
