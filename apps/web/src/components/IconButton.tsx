import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type IconButtonProps = Omit<ComponentProps<typeof Button>, "children" | "aria-label" | "asChild"> & {
  // The accessible name; `tooltip` is the shorter word shown on hover when the name carries a record's or row's name.
  label: string;
  tooltip?: string;
  icon: LucideIcon;
  to?: string;
  search?: Record<string, string>;
  tone?: "muted" | "default";
  // Drawn after the icon: a count, or a dot that says the control holds a setting. Part of the one button, so focus
  // stays on it as the badge comes and goes.
  badge?: ReactNode;
};

export function IconButton({ label, tooltip = label, icon: Icon, to, search, tone = "muted", badge, variant = "ghost", size = "icon-xs", className, ...props }: IconButtonProps) {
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
