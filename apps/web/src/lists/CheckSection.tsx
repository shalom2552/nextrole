import type { LucideIcon } from "lucide-react";
import { type ReactNode, type Ref, useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { bleed, MenuScroller, pickerRow } from "../components/picker/PickerMenu";
import { ColorDot } from "../option-lists/OptionBadge";
import type { CheckRow } from "./list-controls";

interface CheckRowsProps {
  ref?: Ref<HTMLFieldSetElement>;
  rows: readonly CheckRow[];
  onToggle: (key: string) => void;
  touch: boolean;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

export function CheckRows({ rows, onToggle, touch, ...props }: CheckRowsProps) {
  const base = useId();
  return (
    <fieldset {...props} className="flex min-w-0 shrink-0 flex-col">
      {rows.map((row) => {
        const id = `${base}-${row.key}`;
        return (
          <label key={row.key} htmlFor={id} className={cn(pickerRow(touch), "shrink-0 cursor-pointer has-disabled:cursor-default")}>
            <Checkbox id={id} checked={row.checked} disabled={row.fixed} aria-describedby={row.note === undefined ? undefined : `${id}-note`} onCheckedChange={() => onToggle(row.key)} />
            {row.color !== undefined && <ColorDot hex={row.color} />}
            <span className="min-w-0 truncate">{row.label}</span>
            {row.note !== undefined && (
              <span id={`${id}-note`} aria-hidden className="ml-auto shrink-0 text-faint">
                {row.note}
              </span>
            )}
          </label>
        );
      })}
    </fieldset>
  );
}

export const focusFirstCheck = (within: Element | null) => within?.querySelector<HTMLElement>("[data-slot=checkbox]:not(:disabled)")?.focus();

interface CheckSectionProps {
  title: string;
  rows: readonly CheckRow[];
  onToggle: (key: string) => void;
  action?: { label: string; text?: string; icon: LucideIcon; onSelect: () => void } | undefined;
  touch: boolean;
}

export function CheckSection({ title, rows, onToggle, action, touch }: CheckSectionProps) {
  const root = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLFieldSetElement>(null);
  const heading = useId();

  useEffect(() => {
    const scroller = root.current?.closest<HTMLElement>("[data-menu-scroll]");
    if (!scroller) return;
    const mark = () => {
      const top = head.current?.getBoundingClientRect();
      const rows = group.current?.getBoundingClientRect();
      head.current?.toggleAttribute("data-stuck", !!top && !!rows && rows.top < top.bottom - 0.5 && rows.bottom > top.bottom);
    };
    mark();
    scroller.addEventListener("scroll", mark, { passive: true });
    return () => scroller.removeEventListener("scroll", mark);
  }, []);

  function act() {
    action?.onSelect();
    focusFirstCheck(root.current);
  }

  return (
    <div ref={root} className={"flex min-w-0 shrink-0 flex-col"}>
      <div ref={head} data-slot="check-section-head" className={cn(bleed, "sticky top-0 z-10 flex shrink-0 flex-col bg-popover data-stuck:shadow-[0_var(--spacing-hairline)_0_var(--border)]")}>
        <div className={cn("flex items-center justify-between gap-picker-x px-picker-item-x", touch ? "min-h-button-hit" : "min-h-control-sm")}>
          <span id={heading} className="min-w-0 truncate text-field-label text-faint">
            {title}
          </span>
          {action && (
            <Button variant="ghost" size="sm" data-edge="end" aria-label={action.text === undefined ? undefined : action.label} className="text-primary-ink! max-md:text-field-label" onClick={act}>
              <action.icon data-icon="inline-start" />
              {action.text ?? action.label}
            </Button>
          )}
        </div>
      </div>
      <CheckRows ref={group} rows={rows} onToggle={onToggle} touch={touch} aria-labelledby={heading} />
    </div>
  );
}

export function CheckSections({ touch, children }: { touch: boolean; children: ReactNode }) {
  return (
    <MenuScroller
      className={cn(
        bleed,
        "scroll-pt-(--fade-inset) [--fade-inset:calc(var(--check-head)+var(--spacing-hairline))] data-[more~=start]:[--fade-start:0px]",
        touch ? "[--check-head:var(--spacing-button-hit)]" : "[--check-head:var(--spacing-control-sm)]",
      )}
    >
      {children}
    </MenuScroller>
  );
}
