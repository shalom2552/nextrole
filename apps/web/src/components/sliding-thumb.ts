import { type RefObject, useLayoutEffect, useRef } from "react";

const lastChosen = new Map<string, number>();

export const thumbMotion = "transition-[left,right,top,bottom]";

export function useSlidingThumb(root: RefObject<HTMLElement | null>, thumb: RefObject<HTMLElement | null>, chosen: number, choice: string, remember?: string) {
  const shown = useRef(remember === undefined ? chosen : (lastChosen.get(remember) ?? chosen));

  useLayoutEffect(() => {
    const from = shown.current;
    shown.current = chosen;
    if (remember !== undefined) lastChosen.set(remember, chosen);
    const moving = thumb.current;
    const choices = root.current?.querySelectorAll<HTMLElement>(choice);
    const was = choices?.[from];
    const now = choices?.[chosen];
    if (from === chosen || !moving || !was || !now) return;
    moving.style.transition = "none";
    moving.style.left = `${was.offsetLeft - now.offsetLeft}px`;
    moving.style.right = `${now.offsetLeft + now.offsetWidth - was.offsetLeft - was.offsetWidth}px`;
    moving.style.top = `${was.offsetTop - now.offsetTop}px`;
    moving.style.bottom = `${now.offsetTop + now.offsetHeight - was.offsetTop - was.offsetHeight}px`;
    moving.getBoundingClientRect();
    moving.style.transition = "";
    moving.style.left = "";
    moving.style.right = "";
    moving.style.top = "";
    moving.style.bottom = "";
  }, [root, thumb, chosen, choice, remember]);
}
