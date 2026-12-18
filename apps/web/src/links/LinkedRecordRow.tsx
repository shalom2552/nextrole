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

export type RowPress = Omit<ComponentProps<"button">, "type" | "className" | "children"> & Record<`data-${string}`, string>;

interface LinkedRecordRowProps {
  type: EntityType;
  id: string;
  link?: RowLink | undefined;
  press?: RowPress | undefined;
  title: string;
  emptyTitle?: string;
  subtitle?: ReactNode;
  subtitleTone?: WhenTone;
  note?: string;
  avatar?: boolean;
  trailing?: ReactNode;
  actions?: ReactNode;
  lead?: ReactNode;
  box?: ReactNode;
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
  press,
  title,
  emptyTitle,
  subtitle,
  subtitleTone,
  note,
  avatar = true,
  trailing,
  actions,
  lead,
  box,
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
      data-boxed={box ? "" : undefined}
      className={cn(
        "relative flex min-w-0 items-center transition-colors hover:bg-row-hover has-[>a:active,>button:active]:bg-muted data-[state=selected]:bg-primary-tint",
        ruled && !compact && cn("row-rule", lead || avatar ? "rule-start-avatar" : "rule-start-card"),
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
      <RowTarget
        link={link ?? { to: recordPath(type, id) }}
        press={press}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-linked-row self-stretch text-start",
          !compact && "py-linked-row-y",
          lead ? "ps-linked-row" : inCard ? "ps-card" : "ps-linked-row-x",
          inCard ? (actions ? "pe-buttons" : "pe-card") : "pe-linked-row-x",
          twoLines && "min-h-linked-row-min",
        )}
      >
        {avatar &&
          (box ? (
            <span data-slot="linked-row-avatar" className="flex shrink-0">
              <EntityAvatar type={type} title={title} icon={icon} />
            </span>
          ) : (
            <EntityAvatar type={type} title={title} icon={icon} />
          ))}
        <span className={cn("flex min-w-0 flex-col", trailing ? "flex-initial" : "flex-auto")}>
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
        {trailing && <span className="ms-auto flex max-w-linked-row-note flex-1 justify-end text-caption">{trailing}</span>}
      </RowTarget>
      {box && <span className={cn("absolute inset-y-0 flex w-avatar items-center justify-center", inCard ? "start-card" : "start-linked-row-x")}>{box}</span>}
      {actions && <span className={cn("flex shrink-0", inCard ? "pe-card" : "pe-linked-row-x")}>{actions}</span>}
    </li>
  );
}

function RowTarget({ link, press, className, children }: { link: RowLink | { to: string }; press: RowPress | undefined; className: string; children: ReactNode }) {
  if (press)
    return (
      <button type="button" {...press} className={className}>
        {children}
      </button>
    );
  return (
    <Link {...link} className={className}>
      {children}
    </Link>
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
