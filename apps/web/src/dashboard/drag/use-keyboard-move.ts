import { copy, type Dashboard, drawnLayout, moveByKey, placeOf } from "@nextrole/shared";
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { type Latest, type Say, whereText } from "./board-move";
import type { Slide } from "./use-flip";

export interface KeyboardMove {
  lifted: string | null;
  keyDown: (event: KeyboardEvent, root: HTMLElement) => void;
  blur: (event: FocusEvent) => void;
}

interface Held {
  id: string;
  from: Dashboard;
}

const words = copy.dashboard.edit.moving;

const grip = "[data-edit-control=move]";

const arrows: Readonly<Record<string, "up" | "down" | "left" | "right">> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

const cardOf = (target: EventTarget | null): string | undefined =>
  target instanceof Element ? target.closest(grip)?.closest<HTMLElement>("[data-widget-id]")?.dataset.widgetId : undefined;

export function useKeyboardMove(latest: RefObject<Latest>, movable: boolean, slide: Slide, say: Say): KeyboardMove {
  const [lifted, setLifted] = useState<string | null>(null);
  const held = useRef<Held | null>(null);
  const move = useMemo(() => {
    const hold = (next: Held | null) => {
      held.current = next;
      setLifted(next?.id ?? null);
    };
    const where = (dashboard: Dashboard, id: string) => {
      const layout = drawnLayout(dashboard, latest.current.drawn.fit);
      const place = placeOf(layout, id);
      return place ? whereText(layout, id, place) : "";
    };
    const drop = () => {
      const now = held.current;
      if (!now) return;
      hold(null);
      const { dashboard, titleOf } = latest.current.drawn;
      say(words.dropped(titleOf(now.id), where(dashboard, now.id)));
    };
    const put = (root: Element, id: string, to: Dashboard) => {
      slide(root);
      latest.current.place?.({ id, control: "move" }, to);
    };
    return {
      hold,
      drop,
      keyDown: (event: KeyboardEvent, root: HTMLElement) => {
        const id = cardOf(event.target);
        if (id === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
        const { dashboard, fit, titleOf } = latest.current.drawn;
        const now = held.current;
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          if (now) return drop();
          hold({ id, from: dashboard });
          say(`${words.lifted(titleOf(id), where(dashboard, id))} ${words.keys}`);
          return;
        }
        if (now?.id !== id) return;
        if (event.key === "Escape") {
          event.preventDefault();
          hold(null);
          if (now.from !== dashboard) put(root, id, now.from);
          say(words.putBack(titleOf(id)));
          return;
        }
        const key = arrows[event.key];
        if (key === undefined) return;
        event.preventDefault();
        const to = moveByKey(dashboard, id, key, fit);
        if (to === dashboard) return;
        put(root, id, to);
        say(words.moved(where(to, id)));
      },
      blur: (event: FocusEvent) => {
        const now = held.current;
        if (now && event.relatedTarget !== null && cardOf(event.relatedTarget) !== now.id) drop();
      },
    };
  }, [latest, slide, say]);
  useEffect(() => {
    if (!movable) move.hold(null);
  }, [movable, move]);
  useEffect(() => {
    if (lifted === null) return;
    window.addEventListener("pointerdown", move.drop, true);
    return () => window.removeEventListener("pointerdown", move.drop, true);
  }, [lifted, move]);
  return useMemo(() => ({ lifted, keyDown: move.keyDown, blur: move.blur }), [lifted, move]);
}
