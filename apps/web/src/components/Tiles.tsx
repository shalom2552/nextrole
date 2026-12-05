import { type CSSProperties, type ReactNode, useLayoutEffect, useState } from "react";
import { tokenWidth } from "../hooks/use-main-reaches";
import { equalGrid, tileGrid, tilesAcross } from "./tile-rows";

export function useTilesAcross(token: string, observe: "self" | "main" = "self"): [(element: HTMLElement | null) => void, number] {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [across, setAcross] = useState(1);
  useLayoutEffect(() => {
    const main = element?.closest("main");
    const observed = observe === "main" ? [main, main?.querySelector("[data-slot=side-panel-slot]")] : [element];
    if (!element || !observed[0]) return;
    const update = () => {
      const style = getComputedStyle(element);
      const width = element.clientWidth - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
      setAcross(tilesAcross(width, tokenWidth(token), Number.parseFloat(style.columnGap) || 0));
    };
    update();
    const observer = new ResizeObserver(update);
    for (const box of observed) if (box) observer.observe(box);
    return () => observer.disconnect();
  }, [element, token, observe]);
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
