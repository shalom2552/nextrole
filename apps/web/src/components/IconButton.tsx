import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { type ComponentProps, createElement, isValidElement, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { canHover } from "@/lib/can-hover";
import { cn } from "@/lib/utils";
import { HoverTip } from "./HoverTip";

type IconButtonProps = Omit<ComponentProps<typeof Button>, "children" | "aria-label" | "asChild"> & {
  label: string;
  tooltip?: string;
  icon: LucideIcon | ReactElement;
  to?: string;
  search?: Record<string, unknown>;
  href?: string;
  newTab?: boolean;
  tone?: "muted" | "default";
  badge?: ReactNode;
};

export function IconButton({ label, tooltip = label, icon, to, search, href, newTab = false, tone = "muted", badge, variant = "ghost", size = "icon-sm", className, ...props }: IconButtonProps) {
  const glyph = isValidElement(icon) ? icon : createElement(icon);
  return (
    <HoverTip tip={tooltip}>
      <Button
        {...(!canHover() && { "data-slot": "icon-button" })}
        variant={variant}
        size={size}
        aria-label={label}
        className={cn("shrink-0", tone === "muted" && "text-muted-foreground", className)}
        asChild={to !== undefined || href !== undefined}
        {...props}
      >
        {to !== undefined ? (
          <Link to={to} search={search}>
            {glyph}
          </Link>
        ) : href !== undefined ? (
          <a href={href} target={newTab ? "_blank" : undefined} rel="noreferrer">
            {glyph}
          </a>
        ) : (
          <>
            {glyph}
            {badge}
          </>
        )}
      </Button>
    </HoverTip>
  );
}

export const softDisabled = "aria-disabled:cursor-default aria-disabled:opacity-disabled aria-disabled:hover:bg-transparent";

export function Cue({ slot }: { slot: string }) {
  return <span aria-hidden data-slot={slot} className="pointer-events-none absolute top-cue-inset right-cue-inset size-cue rounded-chip bg-primary-ink" />;
}
