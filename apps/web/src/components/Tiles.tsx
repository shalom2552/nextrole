import { cn } from "@/lib/utils";
import { type CSSProperties, type ReactNode, useLayoutEffect, useState } from "react";
import { tokenWidth } from "../hooks/use-main-reaches";
import { equalGrid, tileGrid, tilesAcross } from "./tile-rows";

export function tilesIn(element: HTMLElement, width: number, token: string): number {
  const style = getComputedStyle(element);
  const inner = width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
  return tilesAcross(inner, tokenWidth(token), Number.parseFloat(style.columnGap) || 0);
}

export function useTilesAcross(token: string): [(element: HTMLElement | null) => void, number] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [across, setAcross] = useState(1);
  useLayoutEffect(() => {
    if (!element) return;
    const update = () => setAcross(tilesIn(element, element.clientWidth, token));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, token]);
  return [setElement, across];
}

interface TilesProps<Item> {
  items: readonly Item[];
  equal?: boolean;
  children: (item: Item, span: CSSProperties) => ReactNode;
}

export function Tiles<Item>({ items, equal = false, children }: TilesProps<Item>) {
  const [list, across] = useTilesAcross("--spacing-stage-tile");
  const { columns, spans } = (equal ? equalGrid : tileGrid)(items.length, across);
  return (
    <ul ref={list} style={{ "--tile-columns": `repeat(${columns},minmax(0,1fr))` } as CSSProperties} className="grid auto-rows-fr grid-cols-(--tile-columns) gap-hairline">
      {items.map((item, index) => children(item, { "--tile-span": spans[index] } as CSSProperties))}
    </ul>
  );
}

export function TileName({ name, className }: { name: string; className?: string }) {
  return (
    <span data-slot="tile-name" title={name} className={cn("line-clamp-2 min-w-0 text-ellipsis hyphens-auto", className)}>
      {name}
    </span>
  );
}
