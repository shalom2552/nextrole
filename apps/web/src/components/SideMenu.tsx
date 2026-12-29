import { CheckIcon, ChevronRightIcon, type LucideIcon } from "lucide-react";
import { DropdownMenu as MenuPrimitive } from "radix-ui";
import { type ComponentProps, type ReactElement, type ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";
import { cutTitle } from "./cut-title";
import { pageGutter } from "./page-gutter";
import { MenuRule, MenuScroller, PickerCheckBox, pickerRow } from "./picker/PickerMenu";
import { fieldButton } from "./picker/PickerTrigger";
import { keepForToast, pressedOn } from "./ResponsiveDialog";

const surface =
  "z-50 flex max-h-[min(var(--radix-dropdown-menu-content-available-height),var(--spacing-menu-cap))] flex-col rounded-menu bg-popover p-menu-pad text-body text-popover-foreground shadow-md outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0";

const row = cn(pickerRow(false), "shrink-0 cursor-default select-none data-highlighted:bg-muted data-disabled:opacity-disabled data-disabled:hover:bg-transparent");

const stay = (event: Event) => event.preventDefault();

interface SideMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: ReactElement;
  children: ReactNode;
}

export function SideMenu({ open, onOpenChange, trigger, children }: SideMenuProps) {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <MenuPrimitive.Root open={open} onOpenChange={onOpenChange} modal={false}>
      <MenuPrimitive.Trigger ref={button} asChild onPointerDown={(event) => event.preventDefault()} onClick={() => onOpenChange(!open)}>
        {trigger}
      </MenuPrimitive.Trigger>
      <MenuPrimitive.Portal>
        <MenuPrimitive.Content
          data-slot="side-menu"
          align="start"
          sideOffset={4}
          collisionPadding={pageGutter()}
          onInteractOutside={(event) => {
            keepForToast(event);
            if (pressedOn(event, button.current)) event.preventDefault();
          }}
          className={cn(surface, "w-max min-w-picker-menu max-w-[min(var(--radix-dropdown-menu-content-available-width),var(--spacing-filter-menu))]")}
        >
          {children}
        </MenuPrimitive.Content>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Root>
  );
}

function holdWidth(box: HTMLElement | null, open: boolean) {
  const menu = box?.closest<HTMLElement>("[data-slot=side-menu]");
  if (!menu) return;
  if (open) menu.style.width = `${menu.getBoundingClientRect().width}px`;
  else if ([...menu.querySelectorAll("[aria-haspopup=menu][data-state=open]")].every((other) => other === box)) menu.style.width = "";
}

interface SideListProps {
  label: string;
  name: string;
  text: string | undefined;
  title: string;
  end?: ReactNode;
  action?: { label: string; text: string; icon: LucideIcon; onSelect: () => void } | undefined;
  children: ReactNode;
}

export function SideList({ label, name, text, title, end, action, children }: SideListProps) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  return (
    <MenuPrimitive.Sub onOpenChange={(open) => holdWidth(box.current, open)}>
      <div className="col-span-3 grid grid-cols-subgrid items-center">
        <MenuPrimitive.SubTrigger
          ref={box}
          aria-label={name}
          className="group/side col-span-3 col-start-1 row-start-1 grid cursor-default grid-cols-subgrid items-center px-picker-item-x outline-none select-none"
        >
          <span aria-hidden className="text-field-label text-faint">
            {label}
          </span>
          <span
            className={cn(
              fieldButton,
              "justify-between px-picker-x group-data-highlighted/side:border-rule-strong group-data-highlighted/side:bg-muted group-data-[state=open]/side:bg-muted",
              end === undefined && "col-span-2",
            )}
          >
            <span {...cutTitle(text)} className="min-w-0 truncate">
              {text}
            </span>
            <ChevronRightIcon aria-hidden className="size-picker-chevron shrink-0" />
          </span>
        </MenuPrimitive.SubTrigger>
        {end !== undefined && <div className="z-10 col-start-3 row-start-1 me-picker-item-x">{end}</div>}
      </div>
      <MenuPrimitive.Portal>
        <MenuPrimitive.SubContent
          ref={list}
          data-slot="side-list"
          aria-label={title}
          aria-labelledby={undefined}
          sideOffset={10}
          collisionPadding={pageGutter()}
          className={cn(surface, "w-picker-menu")}
        >
          <MenuScroller>{children}</MenuScroller>
          {action && (
            <>
              <MenuRule />
              <MenuPrimitive.Item
                aria-label={action.label}
                className={cn(row, "text-primary-ink")}
                onSelect={(event) => {
                  stay(event);
                  list.current?.focus();
                  action.onSelect();
                }}
              >
                <action.icon aria-hidden className="size-icon shrink-0" />
                {action.text}
              </MenuPrimitive.Item>
            </>
          )}
        </MenuPrimitive.SubContent>
      </MenuPrimitive.Portal>
    </MenuPrimitive.Sub>
  );
}

interface MenuChoicesProps {
  choices: readonly { value: string; label: string }[];
  checked: string;
  onSelect: (value: string) => void;
}

export function MenuChoices({ choices, checked, onSelect }: MenuChoicesProps) {
  return (
    <MenuPrimitive.RadioGroup value={checked} onValueChange={onSelect}>
      {choices.map((choice) => (
        <MenuPrimitive.RadioItem key={choice.value} value={choice.value} onSelect={stay} className={row}>
          <span {...cutTitle(choice.label)} className="min-w-0 truncate">
            {choice.label}
          </span>
          <MenuPrimitive.ItemIndicator className="ml-auto">
            <CheckIcon aria-hidden className="size-icon text-primary-ink" />
          </MenuPrimitive.ItemIndicator>
        </MenuPrimitive.RadioItem>
      ))}
    </MenuPrimitive.RadioGroup>
  );
}

interface MenuCheckProps {
  checked: boolean;
  disabled?: boolean | undefined;
  onToggle: () => void;
  children: ReactNode;
}

export function MenuCheck({ checked, disabled = false, onToggle, children }: MenuCheckProps) {
  return (
    <MenuPrimitive.CheckboxItem checked={checked} disabled={disabled} onCheckedChange={onToggle} onSelect={stay} className={row}>
      <PickerCheckBox checked={checked} />
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

interface MenuSwitchProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function MenuSwitch({ label, checked, onChange }: MenuSwitchProps) {
  const state = checked ? "checked" : "unchecked";
  return (
    <MenuPrimitive.CheckboxItem checked={checked} onCheckedChange={onChange} onSelect={stay} className={cn(row, "min-h-control justify-between")}>
      <span className="min-w-0 truncate text-field-label text-faint">{label}</span>
      <span aria-hidden data-slot="switch" data-size="default" data-state={state} className="inline-flex shrink-0 items-center rounded-full">
        <span data-slot="switch-thumb" data-state={state} className="block rounded-full transition-transform" />
      </span>
    </MenuPrimitive.CheckboxItem>
  );
}

type MenuButtonProps = Omit<ComponentProps<typeof MenuPrimitive.Item>, "onSelect"> & { onPress: () => void };

export function MenuButton({ onPress, onPointerMove, onPointerLeave, ...props }: MenuButtonProps) {
  return (
    <MenuPrimitive.Item
      {...props}
      onPointerMove={(event) => {
        onPointerMove?.(event);
        event.preventDefault();
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event);
        event.preventDefault();
      }}
      onMouseDown={(event) => event.preventDefault()}
      onSelect={(event) => {
        stay(event);
        onPress();
      }}
    />
  );
}
