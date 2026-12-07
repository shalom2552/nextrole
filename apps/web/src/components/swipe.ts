export type Step = -1 | 1;

export interface SwipeMove {
  startX: number;
  width: number;
  dx: number;
  dy: number;
  ms: number;
}

export interface PageMove {
  shift: number;
  width: number;
  dx: number;
  speed: number;
}

const swipeEdge = 24;
const far = 64;
const flick = { distance: 24, speed: 0.4 };
const sideways = 2;
const settleMs = 1000;
const sidewaysWidgets = "input, textarea, select, [contenteditable]:not([contenteditable='false']), [aria-orientation='horizontal']";

export const byEdge = (startX: number, width: number) => startX < swipeEdge || startX > width - swipeEdge;

export function swipeStep({ startX, width, dx, dy, ms }: SwipeMove): Step | null {
  if (byEdge(startX, width)) return null;
  const across = Math.abs(dx);
  if (across < sideways * Math.abs(dy)) return null;
  const fast = across >= flick.distance && across / Math.max(ms, 1) >= flick.speed;
  if (across < far && !fast) return null;
  return dx < 0 ? 1 : -1;
}

export function pageTurn({ shift, width, dx, speed }: PageMove): Step | null {
  const toward = Math.max(-1, Math.min(1, -shift / width));
  const flicked = Math.abs(dx) >= flick.distance && Math.abs(speed) >= flick.speed;
  const page = flicked ? (speed < 0 ? Math.ceil(toward) : Math.floor(toward)) : Math.abs(toward) > 0.5 ? Math.sign(toward) : 0;
  return page === 1 || page === -1 ? page : null;
}

function ownSideways(element: Element) {
  if (element.matches(sidewaysWidgets)) return true;
  const style = getComputedStyle(element);
  if (!/auto|manipulation|pan-x|pan-left|pan-right/.test(style.touchAction)) return true;
  const scrolls = style.overflowX === "auto" || style.overflowX === "scroll";
  return scrolls && (element.scrollWidth > element.clientWidth || style.overflowY === "hidden" || style.overflowY === "clip");
}

export function startsOnSideways(target: EventTarget | null, surface: Element) {
  for (let at = target instanceof Element ? target : null; at && at !== surface; at = at.parentElement) if (ownSideways(at)) return true;
  return false;
}

export function swallowTap(): AbortController {
  const tap = new AbortController();
  window.addEventListener("touchend", (event) => event.cancelable && event.preventDefault(), { capture: true, passive: false, once: true, signal: tap.signal });
  window.addEventListener("pointerdown", () => tap.abort(), { capture: true, signal: tap.signal });
  window.setTimeout(() => tap.abort(), settleMs);
  return tap;
}
