import type { EntityType } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { EntityAvatar } from "../entities/look";
import { recordPath } from "../entities/paths";

interface LinkedRecordRowProps {
  type: EntityType;
  id: string;
  title: string;
  // Shown faint in place of an empty title: an Application with no Role, listed on its Organization's page.
  emptyTitle?: string;
  subtitle?: string;
  note?: string;
  avatar?: boolean;
  trailing?: ReactNode;
  actions?: ReactNode;
  // A row in a card's flush body spans it, ruled off from the next, as the design's cards show; in a quiet panel section
  // its fill reaches just past the section's edge.
  inCard?: boolean;
}

export function LinkedRecordRow({ type, id, title, emptyTitle, subtitle, note, avatar = true, trailing, actions, inCard = false }: LinkedRecordRowProps) {
  return (
    <li
      data-slot={inCard ? "card-row" : undefined}
      data-row
      className={cn(
        // Hover fills only where a pointer can hover, so a press fills it too, the one sign on a phone that a tap landed.
        "flex min-w-0 items-center transition-colors hover:bg-row-hover has-[>a:active]:bg-muted",
        inCard ? "border-b last:border-b-0" : "-mx-linked-row-x rounded-item",
        inCard && !subtitle && !note ? "min-h-option-row" : "min-h-linked-row-min",
      )}
    >
      {/* The link fills the row but for its own actions, so no strip of the row is dead. A row in a card with one line is
          an item row, as a card's rows are on every page. */}
      <Link
        to={recordPath(type, id)}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-linked-row self-stretch py-linked-row-y",
          inCard ? "px-card" : "px-linked-row-x",
        )}
      >
        {avatar && <EntityAvatar type={type} title={title} />}
        <span className="flex min-w-0 flex-auto flex-col">
          <span className={cn("truncate text-row-title", !title && "text-faint")} title={title || undefined}>
            {title || emptyTitle}
          </span>
          {/* The note shares the subtitle's line, not the name's, so the name keeps the row's width at any length. */}
          {(subtitle || note) && (
            <span className="flex min-w-0 gap-chips text-caption text-muted-foreground">
              {subtitle && (
                <span className="truncate" title={subtitle}>
                  {subtitle}
                </span>
              )}
              {subtitle && note && <span aria-hidden>·</span>}
              {note && (
                <span className={cn("shrink-0 truncate", subtitle && "max-w-linked-row-note")} title={note}>
                  {note}
                </span>
              )}
            </span>
          )}
        </span>
        {/* A badge shrunk in proportion to a long name was cut to one letter, so it keeps its width up to the note's cap. */}
        {trailing && <span className="flex min-w-0 max-w-linked-row-note shrink-0 justify-end">{trailing}</span>}
      </Link>
      {actions && <span className="flex shrink-0 pe-linked-row-x">{actions}</span>}
    </li>
  );
}
