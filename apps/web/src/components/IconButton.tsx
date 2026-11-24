import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type IconButtonProps = Omit<ComponentProps<typeof Button>, "children" | "aria-label" | "asChild"> & {
  label: string;
  tooltip?: string;
  icon: LucideIcon;
  to?: string;
  search?: Record<string, unknown>;
  tone?: "muted" | "default";
  badge?: ReactNode;
};

export function IconButton({ label, tooltip = label, icon: Icon, to, search, tone = "muted", badge, variant = "ghost", size = "icon-sm", className, ...props }: IconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant={variant} size={size} aria-label={label} className={cn("shrink-0", tone === "muted" && "text-muted-foreground", className)} asChild={to !== undefined} {...props}>
          {to !== undefined ? (
            <Link to={to} search={search}>
              <Icon />
            </Link>
          ) : (
            <>
              <Icon />
              {badge}
            </>
          )}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

export function Cue({ slot }: { slot: string }) {
  return <span aria-hidden data-slot={slot} className="pointer-events-none absolute top-cue-inset right-cue-inset size-cue rounded-chip bg-primary-ink" />;
}
