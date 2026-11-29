import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { EllipsisIcon, type LucideIcon } from "lucide-react";
import { type ComponentProps, Fragment, type ReactElement, type ReactNode, type Ref, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { useBackCloses } from "./history-layers";
import { pageGutter } from "./page-gutter";

interface ActionLook {
  id?: string;
  label: string;
  icon: LucideIcon;
  variant?: "default" | "destructive";
  primary?: boolean;
  inMenu?: boolean;
  disabled?: boolean;
  busy?: boolean;
  pressed?: boolean;
  unavailable?: string;
  separated?: boolean;
  afterClose?: (opener: HTMLElement) => void;
}

export type Action = ActionLook &
  ({ onClick: () => void; to?: never } | { to: string; search?: Record<string, unknown>; onClick?: never } | { afterClose: (opener: HTMLElement) => void; onClick?: never; to?: never });

export interface ControlAction {
  key: string;
  control: ReactElement;
}

export type BarAction = Action | ControlAction;

export interface MenuChoice {
  label: string;
  choices: readonly { value: string; label: string }[];
  value: string;
  onChoose: (value: string) => void;
  separated?: boolean;
}

export type MenuEntry = Action | MenuChoice;

const isChoice = (entry: MenuEntry): entry is MenuChoice => "choices" in entry;

const isControl = (action: BarAction): action is ControlAction => "control" in action;

const visibleLimit = { narrow: 2, wide: 3 };

export function ActionRow({ className, ...props }: ComponentProps<"div">) {
  return <div data-action-row="" className={cn("flex min-h-control items-center gap-buttons", className)} {...props} />;
}

export function Actions({ actions, className }: { actions: readonly BarAction[]; className?: string }) {
  const narrow = useBelow("sm");
  const limit = narrow ? visibleLimit.narrow : visibleLimit.wide;
  const buttons = actions.filter((action): action is Action => !isControl(action) && !action.inMenu);
  const primary = buttons.filter((action) => action.primary);
  const others = buttons.filter((action) => !action.primary).slice(0, Math.max(0, limit - primary.length));
  const shown = actions.filter((action) => isControl(action) || primary.includes(action) || others.includes(action));
  const inMenu = actions.filter((action): action is Action => !isControl(action) && !shown.includes(action));

  return (
    <ActionRow className={cn("shrink-0", className)}>
      {shown.map((action) =>
        isControl(action) ? (
          <Fragment key={action.key}>{action.control}</Fragment>
        ) : (
          <ActionButton key={action.label} action={action} labeled={!narrow && action.primary === true} />
        ),
      )}
      {inMenu.length > 0 && <MoreMenu actions={inMenu} />}
    </ActionRow>
  );
}

interface MoreMenuProps {
  actions: readonly MenuEntry[];
  label?: string;
  look?: "outline" | "ghost";
  trigger?: Record<`data-${string}`, string>;
}

export function MoreMenu({ actions, label = copy.common.moreActions, look = "outline", trigger }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const after = useRef<((opener: HTMLElement) => void) | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useBackCloses(open ? 1 : 0, () => setOpen(false));
  const ghost = look === "ghost";
  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <DropdownMenuTrigger asChild>
              <Button
                ref={opener}
                variant={look}
                size={ghost ? "icon-sm" : "icon"}
                aria-label={label}
                className={cn(ghost && "shrink-0 text-muted-foreground")}
                {...trigger}
              >
                <EllipsisIcon />
              </Button>
            </DropdownMenuTrigger>
          </TooltipTrigger>
          <TooltipContent>{copy.common.moreActions}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
      <DropdownMenuContent
        align="end"
        collisionPadding={pageGutter()}
        onCloseAutoFocus={(event) => {
          const run = after.current;
          const button = opener.current;
          if (!run || !button) return;
          after.current = null;
          event.preventDefault();
          run(button);
        }}
      >
        {actions.map((entry, index) => (
          <Fragment key={entry.label}>
            {entry.separated && index > 0 && <DropdownMenuSeparator />}
            {isChoice(entry) ? (
              <MenuChoiceGroup choice={entry} />
            ) : (
              <MenuItem
                action={entry}
                onSelected={() => {
                  after.current = entry.afterClose ?? null;
                }}
              />
            )}
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function MenuChoiceGroup({ choice }: { choice: MenuChoice }) {
  const id = useId();
  return (
    <>
      <DropdownMenuLabel id={id}>{choice.label}</DropdownMenuLabel>
      <DropdownMenuRadioGroup aria-labelledby={id} value={choice.value} onValueChange={choice.onChoose}>
        {choice.choices.map((one) => (
          <DropdownMenuRadioItem key={one.value} value={one.value}>
            {one.label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </>
  );
}

const linked = (action: Action, content: ReactNode) =>
  action.to !== undefined ? (
    <Link to={action.to} search={action.search}>
      {content}
    </Link>
  ) : (
    content
  );

export function ActionButton({ ref, action, labeled }: { ref?: Ref<HTMLButtonElement>; action: Action; labeled: boolean }) {
  const { id, label, icon: Icon, variant = "default", primary, disabled, busy, pressed } = action;
  const content = (
    <>
      <Icon />
      {labeled && label}
    </>
  );
  const button = (
    <Button
      ref={ref}
      id={id}
      variant={primary || variant === "destructive" ? variant : "outline"}
      size={labeled ? "default" : "icon"}
      disabled={disabled}
      aria-disabled={busy || undefined}
      aria-pressed={pressed}
      aria-label={labeled ? undefined : label}
      onClick={action.onClick ?? ((event) => action.afterClose?.(event.currentTarget))}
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

function MenuItem({ action, onSelected }: { action: Action; onSelected: () => void }) {
  const labelId = useId();
  const reasonId = useId();
  const { label, icon: Icon, variant, disabled, unavailable, onClick } = action;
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
      {...(unavailable && { "aria-disabled": true, "aria-labelledby": labelId, "aria-describedby": reasonId })}
      onSelect={(event) => {
        if (unavailable) {
          event.preventDefault();
          return;
        }
        onSelected();
        onClick?.();
      }}
      asChild={action.to !== undefined && !unavailable}
    >
      {unavailable ? (
        <>
          <Icon className="opacity-disabled" />
          <span className="flex min-w-0 flex-col">
            <span id={labelId} className="opacity-disabled">
              {label}
            </span>
            <span id={reasonId} data-slot="menu-item-reason" className="text-menu-note text-faint">
              {unavailable}
            </span>
          </span>
        </>
      ) : (
        linked(action, content)
      )}
    </DropdownMenuItem>
  );
}
