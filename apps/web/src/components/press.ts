import { dragStart, onGrip } from "./drag-start";

export type PressEnd = "drop" | "back" | "gone";

export interface PressHandlers {
  lift: () => boolean;
  move: (x: number, y: number) => void;
  end: (how: PressEnd) => void;
}

export interface Press {
  end: (how: PressEnd) => void;
  lifted: () => boolean;
}

const edgeSpeed = 0.25;

const noop = () => undefined;

export const keepTouchesCancelable = (target: EventTarget, signal: AbortSignal) => target.addEventListener("touchmove", noop, { passive: false, signal });

export function edgeScroll(shown: { top: number; bottom: number }, y: number, startY: number, edge: number): number {
  const depth = y < shown.top + edge ? Math.max(-edge, y - shown.top - edge) : y > shown.bottom - edge ? Math.min(edge, y - shown.bottom + edge) : 0;
  const toward = (y - startY) * Math.sign(depth);
  return toward > dragStart.tolerance ? Math.sign(depth) * Math.min(Math.abs(depth), toward) * edgeSpeed : 0;
}

export function swallowClick(afterRelease: boolean) {
  const off = new AbortController();
  const stop = (event: Event) => {
    event.stopPropagation();
    event.preventDefault();
    off.abort();
  };
  const arm = () => {
    window.addEventListener("click", stop, { capture: true, signal: off.signal });
    window.setTimeout(() => off.abort(), 0);
  };
  if (!afterRelease) return arm();
  window.addEventListener("pointerup", arm, { capture: true, once: true, signal: off.signal });
  window.addEventListener("pointercancel", () => off.abort(), { capture: true, signal: off.signal });
}

export function pressOn(down: PointerEvent, root: HTMLElement, handlers: PressHandlers): Press {
  const touch = down.pointerType === "touch";
  const holds = touch && !onGrip(down.target);
  const off = new AbortController();
  const on = { signal: off.signal };
  let lifted = false;
  let timer = 0;
  const end = (how: PressEnd) => {
    if (off.signal.aborted) return;
    window.clearTimeout(timer);
    off.abort();
    handlers.end(how);
  };
  const begin = () => {
    if (!handlers.lift()) return end("back");
    lifted = true;
    root.setPointerCapture(down.pointerId);
    root.addEventListener("lostpointercapture", (event) => event.target === root && end("back"), on);
    document.getSelection()?.removeAllRanges();
  };
  const ours = (event: PointerEvent) => event.pointerId === down.pointerId;
  window.addEventListener(
    "pointermove",
    (event) => {
      if (!ours(event)) return;
      if (!lifted) {
        const far = Math.hypot(event.clientX - down.clientX, event.clientY - down.clientY);
        if (holds && far > dragStart.tolerance) end("back");
        if (holds || far <= dragStart.distance) return;
        begin();
      }
      if (lifted) handlers.move(event.clientX, event.clientY);
    },
    on,
  );
  window.addEventListener("pointerup", (event) => ours(event) && end("drop"), on);
  window.addEventListener("pointercancel", (event) => ours(event) && end("back"), on);
  window.addEventListener("blur", () => end("back"), on);
  window.addEventListener("dragstart", (event) => event.preventDefault(), on);
  document.addEventListener("selectionchange", () => lifted && document.getSelection()?.removeAllRanges(), on);
  if (touch) {
    window.addEventListener("contextmenu", (event) => event.preventDefault(), on);
    const pressed = down.target;
    const touches = new AbortController();
    const touchOn = { signal: touches.signal, passive: false };
    const hold = (event: Event) => lifted && event.preventDefault();
    pressed?.addEventListener("touchmove", hold, touchOn);
    pressed?.addEventListener(
      "touchend",
      (event) => {
        touches.abort();
        hold(event);
      },
      touchOn,
    );
    pressed?.addEventListener("touchcancel", () => touches.abort(), touchOn);
    if (holds) timer = window.setTimeout(begin, dragStart.delay);
  }
  return { end, lifted: () => lifted };
}
