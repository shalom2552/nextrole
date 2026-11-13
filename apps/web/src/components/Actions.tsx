import { Link } from "@tanstack/react-router";
import { EllipsisIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";

interface ActionBase {
  label: string;
  icon: LucideIcon;
  variant?: "default" | "destructive";
  primary?: boolean;
  inMenu?: boolean;
  disabled?: boolean;
}

export type Action = ActionBase & ({ onClick: () => void; to?: never } | { to: string; onClick?: never });

const visibleLimit = { narrow: 2, wide: 3 };

export function Actions({ actions, className }: { actions: readonly Action[]; className?: string }) {
  const narrow = useBelow("sm");
  const limit = narrow ? visibleLimit.narrow : visibleLimit.wide;
  const buttons = actions.filter((action) => !action.inMenu);
  const shown = buttons.slice(0, limit);
  const inMenu = actions.filter((action) => !shown.includes(action));

  return (
    <div className={cn("flex shrink-0 items-center gap-buttons", className)}>
      {shown.map((action) => (
        <ActionButton key={action.label} action={action} labeled={!narrow && action.primary === true} />
      ))}
      {inMenu.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon-sm" aria-label="More actions">
              <EllipsisIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {inMenu.map((action) => (
              <MenuItem key={action.label} action={action} />
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

function ActionButton({ action, labeled }: { action: Action; labeled: boolean }) {
  const { label, icon: Icon, variant = "default", primary, disabled } = action;
  const content = (
    <>
      <Icon />
      {labeled && label}
    </>
  );
  const button = (
    <Button
      variant={primary || variant === "destructive" ? variant : "outline"}
      size={labeled ? "sm" : "icon-sm"}
      disabled={disabled}
      aria-label={labeled ? undefined : label}
      onClick={action.onClick}
      asChild={action.to !== undefined}
    >
      {action.to !== undefined ? <Link to={action.to}>{content}</Link> : content}
    </Button>
  );
  if (labeled) return button;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function MenuItem({ action }: { action: Action }) {
  const { label, icon: Icon, variant, disabled } = action;
  const content = (
    <>
      <Icon />
      {label}
    </>
  );
  return (
    <DropdownMenuItem
      variant={variant === "destructive" ? "destructive" : "default"}
      disabled={disabled}
      onSelect={action.onClick}
      asChild={action.to !== undefined}
    >
      {action.to !== undefined ? <Link to={action.to}>{content}</Link> : content}
    </DropdownMenuItem>
  );
}
