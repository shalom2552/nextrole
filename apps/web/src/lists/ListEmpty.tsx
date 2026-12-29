import { copy, type EntityType } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { type LucideIcon, PlusIcon, SearchXIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "../components/EmptyState";
import { newLabel, newPath } from "../entities/paths";

type Hiding = Parameters<typeof copy.lists.empty.clear>[0];

interface ListEmptyProps {
  type: EntityType;
  hiding: Hiding | null;
  onClear: () => void;
  newSearch?: Record<string, string>;
  none?: { icon: LucideIcon; title: string; description: string };
  extra?: ReactNode;
}

export function ListEmpty({ type, hiding, onClear, newSearch, none, extra }: ListEmptyProps) {
  const { labels } = type;
  if (hiding) {
    return (
      <EmptyState icon={SearchXIcon} title={copy.lists.empty.noMatches} description={copy.lists.empty.noMatchesBody(labels, hiding)}>
        <Button variant="outline" onClick={onClear}>
          {copy.lists.empty.clear(hiding)}
        </Button>
      </EmptyState>
    );
  }
  const look = none ?? { icon: PlusIcon, title: copy.lists.empty.none(labels.title.many), description: copy.lists.empty.noneBody(labels.title.many) };
  return (
    <EmptyState icon={look.icon} title={look.title} description={look.description}>
      <div className="flex flex-wrap items-center justify-center gap-buttons">
        <Button asChild>
          <Link to={newPath(type)} search={newSearch}>
            <PlusIcon />
            {newLabel(type)}
          </Link>
        </Button>
        {extra}
      </div>
    </EmptyState>
  );
}
