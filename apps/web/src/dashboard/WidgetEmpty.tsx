import type { EntityType } from "@nextrole/shared";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CardState } from "../components/EmptyState";
import { newLabel, newPath } from "../entities/paths";

interface WidgetEmptyProps {
  title: string;
  description?: string | undefined;
  adds?: EntityType;
  addSearch?: Readonly<Record<string, string>>;
  addLabel?: string;
  children?: ReactNode;
}

export function WidgetEmpty({ title, description, adds, addSearch, addLabel, children }: WidgetEmptyProps) {
  const add = adds && (
    <Button asChild variant="outline">
      <Link to={newPath(adds)} search={addSearch}>
        <PlusIcon />
        {addLabel ?? newLabel(adds)}
      </Link>
    </Button>
  );
  return (
    <CardState title={title} description={description}>
      {add ?? children}
    </CardState>
  );
}
