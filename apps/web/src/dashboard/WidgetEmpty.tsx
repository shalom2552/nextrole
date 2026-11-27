import type { EntityType } from "@nextrole/shared";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { newLabel, newPath } from "../entities/paths";

export function WidgetEmpty({ title, description, adds, children }: { title: string; description: string; adds?: EntityType; children?: ReactNode }) {
  return (
    <div data-slot="widget-empty" className="flex flex-col items-start gap-stacked-gap p-card">
      <div className="flex flex-col gap-rows">
        <p className="text-row-title">{title}</p>
        <p className="text-caption text-muted-foreground">{description}</p>
      </div>
      {adds && (
        <Button asChild variant="outline">
          <Link to={newPath(adds)}>
            <PlusIcon />
            {newLabel(adds)}
          </Link>
        </Button>
      )}
      {children}
    </div>
  );
}
