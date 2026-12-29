import type { PointerEvent } from "react";

const isCut = (box: Element) => box.scrollWidth > box.clientWidth && getComputedStyle(box).overflowX !== "visible";

export const cutTitle = (text: string | undefined) => ({
  onPointerEnter: ({ currentTarget: box }: PointerEvent<HTMLElement>) => {
    if (text && [box, ...box.querySelectorAll("*")].some(isCut)) box.title = text;
    else box.removeAttribute("title");
  },
});
