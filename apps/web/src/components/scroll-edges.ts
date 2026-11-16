import { type RefObject, useCallback, useEffect, useLayoutEffect, useState } from "react";

// Which ends of a sideways scrolling row have more past them ("start", "end", both or ""), for its `data-more`, which
// fades that edge (`index.css`) so the row says there is more to scroll to. Pass the returned `measure` as `onScroll`.
export function useScrollEdges(row: RefObject<HTMLElement | null>) {
  const [more, setMore] = useState("");
  const measure = useCallback(() => {
    const box = row.current;
    if (!box) return;
    const end = box.scrollWidth - box.clientWidth - box.scrollLeft;
    setMore([box.scrollLeft > 1 && "start", end > 1 && "end"].filter(Boolean).join(" "));
  }, [row]);
  useLayoutEffect(measure);
  useEffect(() => {
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure]);
  return { more, measure };
}
