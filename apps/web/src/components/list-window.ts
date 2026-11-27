import { defaultRangeExtractor, measureElement, type Range, type Virtualizer } from "@tanstack/react-virtual";
import { type FocusEvent, useCallback, useMemo, useState } from "react";

export interface ListWindowOptions {
  keys: readonly string[];
  kept: readonly (string | null)[];
  overscan: number;
  sizes: Map<string, number>;
  sizeKey: (index: number) => string;
  firstGuess: (index: number) => number;
  refit?: boolean;
}

export function useListWindow<Scroller extends Element | Window>({ keys, kept, overscan, sizes, sizeKey, firstGuess, refit = false }: ListWindowOptions) {
  const indexOf = useMemo(() => new Map(keys.map((key, index) => [key, index])), [keys]);
  const keptAt = kept
    .flatMap((key) => {
      const index = key === null ? undefined : indexOf.get(key);
      return index === undefined ? [] : [index];
    })
    .join(" ");
  const rangeExtractor = useCallback(
    (range: Range) => {
      const near = defaultRangeExtractor(range);
      const more = keptAt === "" ? [] : keptAt.split(" ").map(Number);
      return [...new Set([...near, ...more])].sort((a, b) => a - b);
    },
    [keptAt],
  );
  const getItemKey = useCallback((index: number) => keys[index] ?? index, [keys]);
  return {
    count: keys.length,
    overscan,
    getItemKey,
    estimateSize: (index: number) => sizes.get(sizeKey(index)) ?? firstGuess(index),
    measureElement: (element: Element, entry: ResizeObserverEntry | undefined, instance: Virtualizer<Scroller, Element>) => {
      const size = measureElement(element, entry, instance);
      const key = sizeKey(instance.indexFromElement(element));
      if (size > 0 && !sizes.has(key)) {
        sizes.set(key, size);
        if (refit) queueMicrotask(() => instance.measure());
      }
      return size;
    },
    rangeExtractor,
    initialRect: { width: 0, height: typeof window === "undefined" ? 0 : window.innerHeight },
  };
}

interface FocusKeptWindowOptions {
  keys: readonly string[];
  sizes: Map<string, number>;
  sizeKey: (index: number) => string;
  firstGuess: (index: number) => number;
  windowed?: boolean;
}

export function useFocusKeptWindow<Scroller extends Element | Window>({ keys, sizes, sizeKey, firstGuess, windowed = true }: FocusKeptWindowOptions) {
  const [focused, setFocused] = useState<string | null>(null);
  const options = useListWindow<Scroller>({ keys, kept: [focused], overscan: windowed ? 10 : keys.length, sizes, sizeKey, firstGuess, refit: true });
  const onFocus = (event: FocusEvent<HTMLElement>) => {
    const index = (event.target as Element).closest("[data-index]")?.getAttribute("data-index");
    if (index) setFocused(keys[Number(index)] ?? null);
  };
  return { options, onFocus };
}
