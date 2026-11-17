import type { EntityType } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { EntityAvatar } from "../entities/look";
import { recordPath } from "../entities/paths";

interface LinkedRecordRowProps {
  type: EntityType;
  id: string;
  title: string;
  subtitle?: string;
  avatar?: boolean;
  trailing?: ReactNode;
  actions?: ReactNode;
}

export function LinkedRecordRow({ type, id, title, subtitle, avatar = true, trailing, actions }: LinkedRecordRowProps) {
  return (
    <li data-row className="-mx-linked-row-x flex min-w-0 items-center gap-linked-row rounded-item px-linked-row-x transition-colors hover:bg-row-hover">
      <Link to={recordPath(type, id)} className="flex min-w-0 flex-1 items-center gap-linked-row py-linked-row-y max-md:min-h-button-hit">
        {avatar && <EntityAvatar type={type} title={title} />}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-row-title" title={title}>
            {title}
          </span>
          {subtitle && (
            <span className="truncate text-caption text-muted-foreground" title={subtitle}>
              {subtitle}
            </span>
          )}
        </span>
        {trailing && <span className="flex min-w-0 shrink-0 justify-end">{trailing}</span>}
      </Link>
      {actions}
    </li>
  );
}
