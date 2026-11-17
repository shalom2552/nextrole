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
  subtitle?: string;
  note?: string;
  avatar?: boolean;
  trailing?: ReactNode;
  actions?: ReactNode;
}

export function LinkedRecordRow({ type, id, title, subtitle, note, avatar = true, trailing, actions }: LinkedRecordRowProps) {
  return (
    <li data-row className="-mx-linked-row-x flex min-w-0 items-center gap-linked-row rounded-item px-linked-row-x transition-colors hover:bg-row-hover">
      <Link to={recordPath(type, id)} className="flex min-w-0 flex-1 items-center gap-linked-row py-linked-row-y max-md:min-h-button-hit">
        {avatar && <EntityAvatar type={type} title={title} />}
        <span className="flex min-w-0 flex-auto flex-col">
          <span className="truncate text-row-title" title={title}>
            {title}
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
        {/* Name and trailing each take what their text needs and give way in proportion when they meet. */}
        {trailing && <span className="flex min-w-0 flex-initial justify-end">{trailing}</span>}
      </Link>
      {actions}
    </li>
  );
}
