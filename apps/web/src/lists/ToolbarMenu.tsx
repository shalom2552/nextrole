import type { ListField, ListState } from "@jobtracker/shared";
import { type LucideIcon, SlidersHorizontalIcon } from "lucide-react";
import { type ComponentType, Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import { sheetLists } from "../components/picker/PickerMenu";
import { PickerSurface } from "../components/picker/PickerSurface";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import type { ListChange } from "./use-list-state";

// A control that needs more of the list (Filter's option lists) gets it here, not as a prop of its own.
export interface ListControls {
  fields: readonly ListField[];
  state: ListState;
  onChange: (change: ListChange) => void;
}

export interface ToolbarMenuProps extends ListControls {
  touch: boolean;
}

export interface ToolbarMenuFace {
  icon: LucideIcon;
  text: string;
  // The button's accessible name; it holds `text`, so a voice command naming what shows still finds it.
  name: string;
}

// One entry of the list toolbar. On a desktop it is a button with a popover; on a phone it is a section of the Display
// sheet, or with `display: false` its own icon button beside it (a menu used often enough to keep one tap away).
// `Body` is drawn in all three, so they cannot drift.
export interface ToolbarMenu {
  id: string;
  title: string;
  display: boolean;
  face: (state: ListState, fields: readonly ListField[]) => ToolbarMenuFace;
  Body: ComponentType<ToolbarMenuProps>;
}

interface MenuButtonProps extends ListControls {
  menu: ToolbarMenu;
  touch: boolean;
  disabled: boolean;
}

export function ToolbarMenuButton({ menu, touch, disabled, ...controls }: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  const face = menu.face(controls.state, controls.fields);
  const trigger = touch ? (
    <IconButton label={face.name} tooltip={menu.title} icon={face.icon} variant="outline" size="icon" disabled={disabled} className="size-input" />
  ) : (
    <Button variant="ghost" aria-label={face.name} disabled={disabled} className="min-w-0 max-w-full text-muted-foreground">
      <face.icon aria-hidden />
      <span className="truncate">{face.text}</span>
    </Button>
  );
  return (
    <PickerSurface open={open && !disabled} onOpenChange={setOpen} title={menu.title} trigger={trigger} slot="toolbar-menu">
      {(inSheet) => <menu.Body {...controls} touch={inSheet} />}
    </PickerSurface>
  );
}

interface DisplayProps extends ListControls {
  menus: readonly ToolbarMenu[];
  disabled: boolean;
}

// One phone button for Sort, Group and Columns keeps the toolbar to two rows.
export function DisplayButton({ menus, disabled, ...controls }: DisplayProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label="Display" icon={SlidersHorizontalIcon} variant="outline" size="icon" disabled={disabled} className="size-input" onClick={() => setOpen(true)} />
      <ResponsiveDialog open={open && !disabled} onOpenChange={setOpen} title="Display" autoFocus={false}>
        <div
          data-slot="toolbar-menu"
          className={cn("flex min-h-0 flex-1 flex-col overflow-y-auto px-display-x pt-menu-pad pb-dialog-y **:data-[slot=menu-rule]:-mx-display-x", sheetLists)}
        >
          {menus.map((menu, index) => (
            <Fragment key={menu.id}>
              {index > 0 && <MenuRule />}
              <menu.Body {...controls} touch />
            </Fragment>
          ))}
        </div>
      </ResponsiveDialog>
    </>
  );
}

// Edge to edge, as the picker's footer rule is.
export function MenuRule() {
  return <div data-slot="menu-rule" className="-mx-menu-pad my-menu-pad h-px shrink-0 bg-border" />;
}
