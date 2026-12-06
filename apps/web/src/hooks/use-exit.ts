import { type AnimationEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";

export interface Exit<T> {
  value: T | null;
  shown: boolean;
  node: RefObject<HTMLElement | null>;
  props: {
    ref: (node: HTMLElement | null) => void;
    "data-state": "open" | "closed";
    inert: boolean;
    onAnimationEnd: (event: AnimationEvent<HTMLElement>) => void;
  };
}

export function useExit<T>(value: T | null): Exit<T> {
  const [held, setHeld] = useState(value);
  if (value !== null && value !== held) setHeld(value);
  const shown = value !== null;
  const node = useRef<HTMLElement | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    node.current = element;
  }, []);

  useEffect(() => {
    if (!shown && held !== null && !node.current?.getAnimations?.().length) setHeld(null);
  }, [shown, held]);

  return {
    value: shown ? value : held,
    shown,
    node,
    props: {
      ref,
      "data-state": shown ? "open" : "closed",
      inert: !shown,
      onAnimationEnd: (event) => {
        if (!shown && event.target === event.currentTarget) setHeld(null);
      },
    },
  };
}
