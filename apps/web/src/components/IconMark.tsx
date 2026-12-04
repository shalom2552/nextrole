import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { HoverTip } from "./HoverTip";

interface IconMarkProps {
  label: string;
  tip?: string;
  icon?: LucideIcon;
  className?: string;
  children?: ReactNode;
}

export function IconMark({ label, tip = label, icon: Icon, className, children }: IconMarkProps) {
  return (
    <HoverTip tip={tip}>
      <span role="img" aria-label={label} className={cn("inline-flex shrink-0 items-center justify-center text-faint", className)}>
        {Icon ? <Icon aria-hidden className="size-icon" /> : children}
      </span>
    </HoverTip>
  );
}
