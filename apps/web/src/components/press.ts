import { dragStart } from "./drag-start";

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

export function pressOn(down: PointerEvent, root: HTMLElement, handlers: PressHandlers): Press {
  const touch = down.pointerType === "touch";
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
        if (touch && far > dragStart.tolerance) end("back");
        if (touch || far <= dragStart.distance) return;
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
    timer = window.setTimeout(begin, dragStart.delay);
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
  }
  return { end, lifted: () => lifted };
}
