import type { ListContext, ListField, ListState } from "@jobtracker/shared";
import { ChevronRightIcon, type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { type ComponentType, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { pickerRow, sheetLists, sheetRules } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { SubViewHeader, SubViews, subViewRow } from "./SubViews";
import type { ListChange } from "./use-list-state";

// A control that needs more of the list (Filter's option lists) gets it here, not as a prop of its own.
export interface ListControls {
  fields: readonly ListField[];
  state: ListState;
  onChange: (change: ListChange) => void;
  context: ListContext;
}

export interface ToolbarMenuProps extends ListControls {
  touch: boolean;
  // In the Display sheet, goes back to its list of menus rather than closing it.
  close: () => void;
}

export interface ToolbarMenuFace {
  icon: LucideIcon;
  text: string;
  // The choice after the title, in full text color as the design draws it ("Group: Location").
  detail?: string;
  // Holds `text`, so a voice command naming what shows still finds the button.
  name: string;
  count?: number;
  value: string;
}

// One entry of the list toolbar. On a desktop it is a button with a popover; on a phone it is a section of the Display
// sheet, or with `display: false` its own icon button beside it (a menu used often enough to keep one tap away).
// `Body` is drawn in all three, so they cannot drift.
export interface ToolbarMenu {
  id: string;
  title: string;
  display: boolean;
  face: (state: ListState, fields: readonly ListField[]) => ToolbarMenuFace;
  // What differs from the list's default, in words for the Display button's name ("sorted by Closeness"); null when
  // nothing does.
  changed: (state: ListState, fields: readonly ListField[]) => string | null;
  Body: ComponentType<ToolbarMenuProps>;
  className?: string;
}

interface MenuButtonProps extends ListControls {
  menu: ToolbarMenu;
  touch: boolean;
  disabled: boolean;
}

export function ToolbarMenuButton({ menu, touch, disabled, ...controls }: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  const face = menu.face(controls.state, controls.fields);
  const counted = face.count !== undefined;
  // On a phone one element whether or not a count shows, so a count that comes or goes while the menu is open leaves
  // focus its way back.
  const trigger = touch ? (
    <IconButton
      label={face.name}
      tooltip={menu.title}
      icon={face.icon}
      variant="outline"
      size={counted ? "default" : "icon"}
      disabled={disabled}
      // A default-size button's height is set unlayered in `index.css`; this one stays as tall as the icon buttons beside it.
      className={counted ? "h-input!" : "size-input"}
      badge={counted && <span className="text-primary-ink">{face.count}</span>}
    />
  ) : (
    // The ghost button's color is set unlayered in `index.css`; a count's accent marks itself important to win.
    <Button variant="ghost" aria-label={face.name} disabled={disabled} className={cn("min-w-0 max-w-full", counted && "text-primary-ink!")}>
      <face.icon aria-hidden />
      <span className="truncate">
        {face.text}
        {face.detail !== undefined && <span className="text-foreground">: {face.detail}</span>}
      </span>
      {counted && <span className="flex h-chip shrink-0 items-center rounded-chip bg-primary-tint px-chip-x text-chip">{face.count}</span>}
    </Button>
  );
  return (
    <PickerSurface open={open && !disabled} onOpenChange={setOpen} title={menu.title} trigger={trigger} slot="toolbar-menu" className={menu.className}>
      {(inSheet) => <menu.Body {...controls} touch={inSheet} close={() => setOpen(false)} />}
    </PickerSurface>
  );
}

interface DisplayProps extends ListControls {
  menus: readonly ToolbarMenu[];
  disabled: boolean;
}

// One phone button for Sort, Group and Columns keeps the toolbar to two rows. Its sheet lists them, each with its choice,
// and a tap opens that menu's body, so the sheet stays short however many fields each lists.
export function DisplayButton({ menus, disabled, ...controls }: DisplayProps) {
  const [open, setOpen] = useState(false);
  // The menus' own faces are not shown on a phone, so a dot says that the list is sorted or grouped other than by default.
  const changed = disabled ? [] : menus.flatMap((menu) => menu.changed(controls.state, controls.fields) ?? []);

  return (
    <>
      <IconButton
        label={["Display", ...changed].join(", ")}
        tooltip="Display"
        icon={SlidersHorizontalIcon}
        variant="outline"
        size="icon"
        disabled={disabled}
        className="relative size-input"
        onClick={() => setOpen(true)}
        badge={changed.length > 0 && <span data-slot="display-cue" className="absolute top-cue-inset right-cue-inset size-cue rounded-chip bg-primary-ink" />}
      />
      <ResponsiveDialog open={open && !disabled} onOpenChange={setOpen} title="Display" autoFocus={false}>
        <div data-slot="toolbar-menu" className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-display-x pt-menu-pad pb-dialog-y", sheetRules, sheetLists)}>
          <SubViews
            touch
            list={(open) =>
              menus.map((menu) => {
                const face = menu.face(controls.state, controls.fields);
                return (
                  <button
                    key={menu.id}
                    type="button"
                    {...subViewRow(menu.id)}
                    aria-label={face.name}
                    onClick={() => open(menu.id)}
                    className={cn(pickerRow(true), "shrink-0")}
                  >
                    <face.icon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
                    <span className="shrink-0">{menu.title}</span>
                    <span className="ml-auto min-w-0 truncate text-faint">{face.value}</span>
                    <ChevronRightIcon aria-hidden className="size-icon shrink-0 text-faint" />
                  </button>
                );
              })
            }
          >
            {(id, back) => {
              const menu = menus.find((candidate) => candidate.id === id);
              return (
                menu && (
                  <>
                    <SubViewHeader title={menu.title} onBack={back} />
                    <menu.Body {...controls} touch close={back} />
                  </>
                )
              );
            }}
          </SubViews>
        </div>
      </ResponsiveDialog>
    </>
  );
}
