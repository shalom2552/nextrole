import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { EllipsisIcon, type LucideIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { useBackCloses } from "./history-layers";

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

// Every row of controls side by side (a page bar's or header's actions, a toolbar row, a dialog's footer): one center
// line, one gap, at least a control tall. `data-action-row` marks it for browser layout checks, which hold its controls
// to one center and, kind by kind, one height.
export function ActionRow({ className, ...props }: ComponentProps<"div">) {
  return <div data-action-row="" className={cn("flex min-h-control items-center gap-buttons", className)} {...props} />;
}

export function Actions({ actions, className }: { actions: readonly Action[]; className?: string }) {
  const narrow = useBelow("sm");
  const limit = narrow ? visibleLimit.narrow : visibleLimit.wide;
  const buttons = actions.filter((action) => !action.inMenu);
  const shown = buttons.slice(0, limit);
  const inMenu = actions.filter((action) => !shown.includes(action));

  return (
    <ActionRow className={cn("shrink-0", className)}>
      {shown.map((action) => (
        <ActionButton key={action.label} action={action} labeled={!narrow && action.primary === true} />
      ))}
      {inMenu.length > 0 && <MoreMenu actions={inMenu} />}
    </ActionRow>
  );
}

// The "…" button and its menu alone, for a row that lays out its own controls (a record's header).
export function MoreMenu({ actions }: { actions: readonly Action[] }) {
  const [open, setOpen] = useState(false);
  useBackCloses(open ? 1 : 0, () => setOpen(false));
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      {/* Its own provider, as a record's header may render outside the shell's (`AppShell`). */}
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label={copy.common.moreActions}>
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>{copy.common.moreActions}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DropdownMenuContent align="end">
        {actions.map((action) => (
          <MenuItem key={action.label} action={action} />
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// An action that goes somewhere is a link inside its button or menu item (`asChild`).
const linked = (action: Action, content: ReactNode) => (action.to !== undefined ? <Link to={action.to}>{content}</Link> : content);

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
      size={labeled ? "default" : "icon"}
      disabled={disabled}
      aria-label={labeled ? undefined : label}
      onClick={action.onClick}
      asChild={action.to !== undefined}
    >
      {linked(action, content)}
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
      {linked(action, content)}
    </DropdownMenuItem>
  );
}
