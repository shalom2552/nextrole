import { copy } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Action, Actions } from "../components/Actions";

export type ListCreate = Pick<Extract<Action, { to: string }>, "label" | "to" | "search">;

export function ListNewButton({ create, phone }: { create: ListCreate; phone: boolean }) {
  if (!phone) return <Actions actions={[{ ...create, icon: PlusIcon, primary: true }]} />;
  return (
    <Button asChild aria-label={create.label} className="w-control shrink-0 px-0 min-[25rem]:w-auto min-[25rem]:px-button-x">
      <Link to={create.to} search={create.search}>
        <PlusIcon />
        <span className="hidden min-[25rem]:inline">{copy.lists.toolbar.new}</span>
      </Link>
    </Button>
  );
}
