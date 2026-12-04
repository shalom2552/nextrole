import { type CSSProperties, type ReactNode, type RefObject, useLayoutEffect, useRef, useState } from "react";
import { tokenWidth } from "../hooks/use-main-reaches";
import { equalGrid, tileGrid, tilesAcross } from "./tile-rows";

function useTilesAcross(): [RefObject<HTMLUListElement | null>, number] {
  const list = useRef<HTMLUListElement>(null);
  const [across, setAcross] = useState(1);
  useLayoutEffect(() => {
    const element = list.current;
    if (!element) return;
    const update = () => setAcross(tilesAcross(element.clientWidth, tokenWidth("--spacing-stage-tile"), Number.parseFloat(getComputedStyle(element).columnGap) || 0));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [list, across];
}

interface TilesProps<Item> {
  items: readonly Item[];
  equal?: boolean;
  children: (item: Item, span: CSSProperties) => ReactNode;
}

export function Tiles<Item>({ items, equal = false, children }: TilesProps<Item>) {
  const [list, across] = useTilesAcross();
  const { columns, spans } = (equal ? equalGrid : tileGrid)(items.length, across);
  return (
    <ul ref={list} style={{ "--tile-columns": `repeat(${columns},minmax(0,1fr))` } as CSSProperties} className="grid auto-rows-fr grid-cols-(--tile-columns) gap-hairline">
      {items.map((item, index) => children(item, { "--tile-span": spans[index] } as CSSProperties))}
    </ul>
  );
}
