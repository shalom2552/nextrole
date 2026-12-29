import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { CheckIcon, EllipsisIcon, type LucideIcon } from "lucide-react";
import { createElement, Fragment, isValidElement, type MouseEvent, type ReactElement, type ReactNode, type Ref, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { IconButton } from "./IconButton";
import { ActionRow } from "./page-parts";
import { MenuRowIcon, MenuRows, MenuRule, menuHeading, menuRow, PickerAction } from "./picker/PickerMenu";
import { type PickerOpener, PickerSurface } from "./picker/PickerSurface";

interface ActionLook {
  id?: string;
  label: string;
  icon: LucideIcon;
  variant?: "default" | "destructive";
  primary?: boolean;
  inMenu?: boolean;
  disabled?: boolean;
  busy?: boolean;
  unavailable?: string;
  separated?: boolean;
  afterClose?: (opener: HTMLElement) => void;
}

type ActionTarget =
  | { onClick: () => void; to?: never }
  | { to: string; search?: Record<string, unknown>; onClick?: never }
  | { afterClose: (opener: HTMLElement) => void; onClick?: never; to?: never };

export type Action = ActionLook & ActionTarget;

type ButtonAction = Omit<ActionLook, "icon"> & ActionTarget & { icon: LucideIcon | ReactElement; pressed?: boolean; text?: string };

interface ControlAction {
  key: string;
  control: ReactElement;
}

export type BarAction = Action | ControlAction;

interface MenuChoice {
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
        isControl(action) ? <Fragment key={action.key}>{action.control}</Fragment> : <ActionButton key={action.label} action={action} labeled={action.primary === true && !narrow} />,
      )}
      {inMenu.length > 0 && <MoreMenu actions={inMenu} />}
    </ActionRow>
  );
}

interface MoreMenuProps {
  actions: readonly MenuEntry[];
  label?: string;
  look?: "outline" | "ghost";
  size?: "icon" | "icon-sm";
  icon?: LucideIcon;
  trigger?: Record<`data-${string}`, string>;
}

export function MoreMenu({ actions, label = copy.common.moreActions, look = "outline", size, icon, trigger }: MoreMenuProps) {
  const [open, setOpen] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const ghost = look === "ghost";
  const short = icon ? label : copy.common.moreActions;
  return (
    <ActionsMenu
      actions={actions}
      label={label}
      short={short}
      open={open}
      onOpenChange={setOpen}
      opener={() => opener.current}
      at={{
        trigger: (
          <IconButton
            ref={opener}
            label={label}
            tooltip={short}
            icon={icon ?? EllipsisIcon}
            variant={look}
            size={size ?? (ghost ? "icon-sm" : "icon")}
            tone={ghost ? "muted" : "default"}
            {...trigger}
          />
        ),
      }}
    />
  );
}

interface ActionsMenuProps {
  actions: readonly MenuEntry[];
  label: string;
  short: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opener: () => HTMLElement | null;
  at: PickerOpener;
}

export function ActionsMenu({ actions, label, short, open, onOpenChange, opener, at }: ActionsMenuProps) {
  const after = useRef<(() => void) | null>(null);

  function choose(run: (() => void) | undefined, next: ((opener: HTMLElement) => void) | undefined) {
    const button = opener();
    after.current = next && button ? () => next(button) : null;
    onOpenChange(false);
    run?.();
  }

  function afterClose() {
    const run = after.current;
    after.current = null;
    if (!run) return false;
    run();
    return true;
  }

  return (
    <PickerSurface open={open} onOpenChange={onOpenChange} title={label} shortTitle={short} slot="more-menu" popup="menu" align="end" afterClose={afterClose} {...at}>
      {(touch) => (
        <MenuRows label={label}>
          {actions.map((entry) => (
            <Fragment key={entry.label}>
              {entry.separated && <MenuRule />}
              {isChoice(entry) ? (
                <MenuChoiceGroup choice={entry} touch={touch} onChoose={(value) => choose(() => entry.onChoose(value), undefined)} />
              ) : (
                <MenuItem action={entry} touch={touch} onChoose={() => choose(entry.onClick, entry.afterClose)} />
              )}
            </Fragment>
          ))}
        </MenuRows>
      )}
    </PickerSurface>
  );
}

function MenuChoiceGroup({ choice, touch, onChoose }: { choice: MenuChoice; touch: boolean; onChoose: (value: string) => void }) {
  const id = useId();
  return (
    <fieldset aria-labelledby={id} className="flex min-w-0 flex-col">
      <div id={id} className={menuHeading}>
        {choice.label}
      </div>
      {choice.choices.map((one) => {
        const checked = one.value === choice.value;
        return (
          <button key={one.value} type="button" role="menuitemradio" aria-checked={checked} onClick={() => onChoose(one.value)} className={menuRow(touch)}>
            <span className="min-w-0 truncate">{one.label}</span>
            <CheckIcon aria-hidden className={cn("ml-auto size-icon shrink-0", !checked && "invisible")} />
          </button>
        );
      })}
    </fieldset>
  );
}

const linked = (action: ButtonAction, content: ReactNode) =>
  action.to !== undefined ? (
    <Link to={action.to} search={action.search}>
      {content}
    </Link>
  ) : (
    content
  );

export function ActionButton({ ref, action, labeled }: { ref?: Ref<HTMLButtonElement>; action: ButtonAction; labeled: boolean }) {
  const { id, label, icon, variant = "default", primary, disabled, busy, pressed, text } = action;
  const look = primary || variant === "destructive" ? variant : "outline";
  const press = {
    ref,
    id,
    disabled,
    "aria-disabled": busy || undefined,
    "aria-pressed": pressed,
    onClick: action.onClick ?? ((event: MouseEvent<HTMLButtonElement>) => action.afterClose?.(event.currentTarget)),
  };
  if (!labeled) return <IconButton {...press} label={label} icon={icon} variant={look} size="icon" tone="default" to={action.to} search={action.to !== undefined ? action.search : undefined} />;
  return (
    <Button {...press} aria-label={text && label} variant={look} size="default" asChild={action.to !== undefined}>
      {linked(
        action,
        <>
          {isValidElement(icon) ? icon : createElement(icon)}
          {text ?? label}
        </>,
      )}
    </Button>
  );
}

function MenuItem({ action, touch, onChoose }: { action: Action; touch: boolean; onChoose: () => void }) {
  const { label, icon, variant, disabled, unavailable } = action;
  if (action.to !== undefined && !disabled && !unavailable) {
    return (
      <Link to={action.to} search={action.search} role="menuitem" onClick={onChoose} className={menuRow(touch)}>
        <MenuRowIcon icon={icon} />
        <span className="min-w-0 truncate">{label}</span>
      </Link>
    );
  }
  return <PickerAction label={label} icon={icon} touch={touch} disabled={disabled || unavailable !== undefined} note={unavailable} destructive={variant === "destructive"} onSelect={onChoose} />;
}
