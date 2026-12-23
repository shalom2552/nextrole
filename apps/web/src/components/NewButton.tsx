import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Actions } from "./Actions";

export type NewAction = { id?: string; label: string } & ({ to: string; search?: Record<string, unknown>; onClick?: never } | { onClick: () => void; to?: never; search?: never });

export function NewButton({ create, phone }: { create: NewAction; phone: boolean }) {
  if (!phone) return <Actions actions={[{ ...create, icon: PlusIcon, primary: true }]} />;
  const content = (
    <>
      <PlusIcon />
      <span className="hidden min-[25rem]:inline">{copy.lists.toolbar.new}</span>
    </>
  );
  return (
    <Button asChild={create.to !== undefined} id={create.id} aria-label={create.label} onClick={create.onClick} className="w-control shrink-0 px-0 min-[25rem]:w-auto min-[25rem]:px-button-x">
      {create.to !== undefined ? (
        <Link to={create.to} search={create.search}>
          {content}
        </Link>
      ) : (
        content
      )}
    </Button>
  );
}
