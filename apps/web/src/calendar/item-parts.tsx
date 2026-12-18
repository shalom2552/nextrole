import { copy, type DatedItem, type EntitySlug, formatLongDay } from "@nextrole/shared";
import type { ComponentProps, CSSProperties, KeyboardEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { entityLooks } from "../entities/look";
import { colorStyle } from "../option-lists/OptionBadge";
import { pieceKey } from "./layout";

export interface ItemParts {
  timeZone: string;
  labelOf: (item: DatedItem) => string;
  onOpen: (item: DatedItem, opener: HTMLElement) => void;
  onDelete: (item: DatedItem) => boolean;
  hexOf: (id: string | null) => string | undefined;
}

export const dayName = (day: string, today: string) => {
  const name = formatLongDay(day);
  return day === today ? copy.calendar.todayName(name) : name;
};

export type Slot = -1 | 0 | 1;

export const itemLook = "overflow-hidden rounded-item border border-rule-strong bg-surface-2 text-start text-foreground transition-colors [--tint-edge:var(--rule-strong)] data-dragged:opacity-idle";

export const pressLook = "outline-none transition-colors hover:bg-row-hover focus-visible:ring-2 focus-visible:ring-ring";

export const shownOnly = (root: ParentNode, selector: string) => [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => !element.closest("[inert]"));

export function itemAfter(button: HTMLElement, series?: string): HTMLElement | undefined {
  const calendar = button.closest("[data-slot=calendar]");
  const going = (id = "") => id === button.dataset.itemId || (series !== undefined && (id === series || id.startsWith(`${series}:`)));
  const others = (calendar ? shownOnly(calendar, "button[data-item-id]") : []).filter((other) => !going(other.dataset.itemId));
  return others.find((other) => button.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING) ?? others.at(-1);
}

export function Pane({ step, fill = false, className, style, children }: { step: Slot; fill?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  const beside = step !== 0;
  return (
    <div
      inert={beside}
      aria-hidden={beside || undefined}
      data-beside={beside ? "" : undefined}
      data-step={step}
      style={fill ? { translate: `${step * 100}%`, ...style } : style}
      className={cn(
        "grid grid-cols-(--calendar-week)",
        fill ? "absolute inset-0 contain-strict" : beside ? "absolute inset-y-0 w-full overflow-clip" : "relative",
        !fill && step === -1 && "right-full",
        !fill && step === 1 && "left-full",
        className,
      )}
    >
      {children}
    </div>
  );
}

export type ItemButtonProps = Omit<ComponentProps<"button">, "type" | "onClick"> & { item: DatedItem; selected: boolean; parts: ItemParts };

export function ItemButton({ item, selected, parts, className, style, ...props }: ItemButtonProps) {
  const hex = parts.hexOf(item.color);
  const tinted = hex !== undefined;
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if ((event.key !== "Delete" && event.key !== "Backspace") || event.altKey || event.ctrlKey || event.metaKey) return;
    const after = itemAfter(event.currentTarget);
    if (!parts.onDelete(item)) return;
    event.preventDefault();
    after?.focus();
  }
  return (
    <button
      type="button"
      data-item-type={item.type}
      data-item-id={pieceKey(item)}
      data-selected={selected ? "true" : undefined}
      data-tint={tinted ? "" : undefined}
      aria-label={parts.labelOf(item)}
      title={item.title}
      style={tinted ? { ...colorStyle(hex), ...style } : style}
      onClick={(event) => parts.onOpen(item, event.currentTarget)}
      onKeyDown={onKeyDown}
      className={cn(itemLook, "hover:border-control-edge hover:[--tint-edge:var(--control-edge)] data-past:not-data-selected:opacity-past", className)}
      {...props}
    />
  );
}

export function ChipText({ item }: { item: DatedItem }) {
  const Icon = entityLooks[item.type as EntitySlug]?.icon;
  return (
    <>
      {Icon && <Icon aria-hidden data-slot="calendar-chip-icon" className="size-icon shrink-0 text-muted-foreground" />}
      <ChipTitle item={item} />
    </>
  );
}

export function ChipTitle({ item }: { item: DatedItem }) {
  return <span className={cn("min-w-0 truncate", item.done && "text-faint line-through")}>{item.title}</span>;
}
