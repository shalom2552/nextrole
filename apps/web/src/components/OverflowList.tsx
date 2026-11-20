import { copy } from "@nextrole/shared";
import { type ReactElement, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface Fit {
  available: number;
  widths: readonly number[];
  moreWidth: number;
  gap: number;
}

export function fitCount({ available, widths, moreWidth, gap }: Fit): number {
  const total = widths.reduce((sum, width) => sum + width, 0) + gap * Math.max(widths.length - 1, 0);
  if (total <= available) return widths.length;
  let used = moreWidth;
  let count = 0;
  for (const width of widths) {
    if (used + gap + width > available) break;
    used += gap + width;
    count += 1;
  }
  return Math.max(count, 1);
}

interface OverflowListProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  renderMore: (hidden: readonly T[]) => ReactNode;
  className?: string;
}

// Its width must not depend on its content (a fixed table column, a flex item with a zero basis).
export function OverflowList<T>({ items, getKey, renderItem, renderMore, className }: OverflowListProps<T>) {
  const container = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [count, setCount] = useState(items.length);
  // Re-measured when the items change; a change in their widths alone resizes the ruler, which is observed.
  const itemKeys = items.map(getKey).join("\n");

  // biome-ignore lint/correctness/useExhaustiveDependencies: `itemKeys` is the trigger to re-measure; the ruler is read from the DOM.
  useLayoutEffect(() => {
    const box = container.current;
    const ruler = measure.current;
    if (!box || !ruler) return;
    function update() {
      if (!box || !ruler) return;
      const children = [...ruler.children] as HTMLElement[];
      const widths = children.slice(0, -1).map((child) => child.getBoundingClientRect().width);
      const moreWidth = children.at(-1)?.getBoundingClientRect().width ?? 0;
      const gap = Number.parseFloat(getComputedStyle(ruler).columnGap) || 0;
      setCount(fitCount({ available: box.clientWidth, widths, moreWidth, gap }));
    }
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    observer.observe(ruler);
    return () => observer.disconnect();
  }, [itemKeys]);

  const shown = items.slice(0, count);
  const hidden = items.slice(count);

  return (
    <div ref={container} className={cn("relative flex h-full min-w-0 items-center overflow-hidden", className)}>
      <ul className="flex min-w-0 items-center gap-chips">
        {shown.map((item) => (
          <li key={getKey(item)} className="flex min-w-0">
            {renderItem(item)}
          </li>
        ))}
        {hidden.length > 0 && <li className="flex shrink-0">{renderMore(hidden)}</li>}
      </ul>
      <div ref={measure} aria-hidden className="pointer-events-none invisible absolute top-0 left-0 flex gap-chips whitespace-nowrap">
        {items.map((item) => (
          <span key={getKey(item)} className="flex shrink-0">
            {renderItem(item)}
          </span>
        ))}
        <span className="flex shrink-0">{renderMore(items)}</span>
      </div>
    </div>
  );
}

// The "+N" an `OverflowList` shows for what it hides (`renderMore`): their names on hover, and to a screen reader in words.
// Not a control: it often sits in a row that opens on a tap, where a button would be a control inside a control.
export function HiddenNames({ names, children }: { names: readonly string[]; children: ReactElement }) {
  const joined = names.join(", ");
  return (
    <>
      <Tooltip>
        <TooltipTrigger asChild>{children}</TooltipTrigger>
        <TooltipContent>{joined}</TooltipContent>
      </Tooltip>
      <span className="sr-only">{copy.common.components.overflowList.hidden(joined)}</span>
    </>
  );
}
