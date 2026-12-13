import type { EntityType } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode, Ref } from "react";
import { cn } from "@/lib/utils";
import { MarkedName } from "../components/ArchivedMark";
import { RepeatMark } from "../components/RepeatMark";
import { type WhenTone, whenTones } from "../components/when-tone";
import { EntityAvatar } from "../entities/look";
import { recordPath } from "../entities/paths";

export interface RowLink {
  to: string;
  search: Record<string, string>;
}

interface LinkedRecordRowProps {
  type: EntityType;
  id: string;
  link?: RowLink | undefined;
  title: string;
  emptyTitle?: string;
  subtitle?: ReactNode;
  subtitleTone?: WhenTone;
  note?: string;
  avatar?: boolean;
  trailing?: ReactNode;
  actions?: ReactNode;
  lead?: ReactNode;
  inCard?: boolean;
  ruled?: boolean;
  compact?: boolean;
  twoLines?: boolean;
  icon?: LucideIcon;
  archived?: boolean;
  done?: boolean;
  overdue?: boolean;
  muted?: boolean;
  ref?: Ref<HTMLLIElement>;
  item?: Omit<ComponentProps<"li">, "className" | "children" | "ref">;
}

export function LinkedRecordRow({
  type,
  id,
  link,
  title,
  emptyTitle,
  subtitle,
  subtitleTone,
  note,
  avatar = true,
  trailing,
  actions,
  lead,
  inCard = false,
  ruled = inCard,
  compact = false,
  twoLines = false,
  icon,
  archived = false,
  done = false,
  overdue = false,
  muted = false,
  ref,
  item,
}: LinkedRecordRowProps) {
  const second = !!subtitle || !!note;
  return (
    <li
      {...item}
      ref={ref}
      data-slot={inCard ? "card-row" : undefined}
      data-row
      data-compact={compact || undefined}
      className={cn(
        "flex min-w-0 items-center transition-colors hover:bg-row-hover has-[>a:active]:bg-muted data-[state=selected]:bg-primary-tint",
        ruled && !compact && "border-b last:border-b-0",
        !inCard && "-mx-linked-row-x rounded-item",
        compact ? "min-h-compact-row" : inCard && !second && !twoLines ? "min-h-option-row" : "min-h-linked-row-min",
      )}
    >
      {lead && (
        <span className={cn("flex shrink-0 items-center", inCard ? "ps-card" : "ps-linked-row-x")}>
          <span data-slot="linked-row-lead" className="flex w-avatar justify-center">
            {lead}
          </span>
        </span>
      )}
      <Link
        {...(link ?? { to: recordPath(type, id) })}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-linked-row self-stretch",
          !compact && "py-linked-row-y",
          lead ? "ps-linked-row" : inCard ? "ps-card" : "ps-linked-row-x",
          inCard ? (actions ? "pe-buttons" : "pe-card") : "pe-linked-row-x",
          twoLines && "min-h-linked-row-min",
        )}
      >
        {avatar && <EntityAvatar type={type} title={title} icon={icon} />}
        <span className={cn("flex min-w-0 flex-col", trailing ? "flex-[0_1_auto]" : "flex-auto")}>
          <MarkedName
            archived={archived}
            name={
              <span
                data-slot="linked-row-title"
                className={cn("truncate", compact ? "text-body" : "text-row-title", (!title || done || muted) && "text-faint", done && "line-through", overdue && !done && "text-overdue")}
                title={title || undefined}
              >
                {title || emptyTitle}
              </span>
            }
          />
          {second && (
            <span className="flex min-h-lh min-w-0 gap-chips text-caption text-muted-foreground">
              {subtitle && (
                <span
                  data-slot="linked-row-subtitle"
                  data-tone={subtitleTone}
                  className={cn("truncate", subtitleTone && whenTones[subtitleTone])}
                  title={typeof subtitle === "string" ? subtitle : undefined}
                >
                  {subtitle}
                </span>
              )}
              {note && (
                <span data-slot="linked-row-note" className={cn("truncate", subtitle && "max-w-linked-row-note shrink-0")} title={note}>
                  {subtitle && (
                    <span aria-hidden className="me-chips">
                      ·
                    </span>
                  )}
                  {note}
                </span>
              )}
            </span>
          )}
        </span>
        {trailing && <span className="ms-auto flex max-w-linked-row-note flex-[1_1000_auto] justify-end text-caption">{trailing}</span>}
      </Link>
      {actions && <span className={cn("flex shrink-0", inCard ? "pe-card" : "pe-linked-row-x")}>{actions}</span>}
    </li>
  );
}

export function RowWhen({ tone, rule, children }: { tone?: WhenTone | undefined; rule?: unknown; children: string }) {
  return (
    <span className="flex min-w-0 items-center gap-inline text-caption tabular-nums">
      <span data-tone={tone} className={cn("truncate", whenTones[tone ?? "due"])}>
        {children}
      </span>
      <RepeatMark value={rule} />
    </span>
  );
}
