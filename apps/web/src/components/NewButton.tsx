import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { ChevronDownIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { type Action, Actions } from "./Actions";
import { MenuRows, PickerAction } from "./picker/PickerMenu";
import { PickerSurface } from "./picker/PickerSurface";

export type NewAction = { id?: string; label: string; menu?: readonly Action[] } & (
  | { to: string; search?: Record<string, unknown>; onClick?: never }
  | { onClick: () => void; to?: never; search?: never }
);

function SplitMenu({ actions }: { actions: readonly Action[] }) {
  const [open, setOpen] = useState(false);
  return (
    <PickerSurface
      slot="new-menu"
      open={open}
      onOpenChange={setOpen}
      title={copy.common.moreActions}
      align="end"
      trigger={
        <Button
          type="button"
          aria-label={copy.common.moreActions}
          className="w-control shrink-0 px-0 md:w-8 md:rounded-l-none md:border-l md:border-primary-foreground/20"
        >
          <ChevronDownIcon className="size-icon" />
        </Button>
      }
    >
      {(touch) => (
        <MenuRows label={copy.common.moreActions}>
          {actions.map((action) => (
            <PickerAction
              key={action.label}
              label={action.label}
              icon={action.icon}
              touch={touch}
              disabled={action.disabled}
              onSelect={() => {
                setOpen(false);
                if (action.onClick) action.onClick();
              }}
            />
          ))}
        </MenuRows>
      )}
    </PickerSurface>
  );
}

export function NewButton({ create, phone }: { create: NewAction; phone: boolean }) {
  const hasMenu = create.menu !== undefined && create.menu.length > 0;
  if (!phone && !hasMenu) return <Actions actions={[{ ...create, icon: PlusIcon, primary: true }]} />;
  const content = phone ? (
    <>
      <PlusIcon />
      <span className="hidden min-[25rem]:inline">{copy.lists.toolbar.new}</span>
    </>
  ) : (
    <>
      <PlusIcon data-icon="inline-start" />
      {create.label}
    </>
  );
  const button = (
    <Button
      asChild={create.to !== undefined}
      id={create.id}
      aria-label={phone ? create.label : undefined}
      onClick={create.onClick}
      className={cn(phone ? "w-control shrink-0 px-0 min-[25rem]:w-auto min-[25rem]:px-button-x" : "shrink-0", hasMenu && "md:rounded-r-none")}
    >
      {create.to !== undefined ? (
        <Link to={create.to} search={create.search}>
          {content}
        </Link>
      ) : (
        content
      )}
    </Button>
  );
  if (!hasMenu) return button;
  return (
    <div className="inline-flex shrink-0 items-center gap-buttons md:gap-0">
      {button}
      <SplitMenu actions={create.menu as readonly Action[]} />
    </div>
  );
}
