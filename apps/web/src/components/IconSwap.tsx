import type { LucideIcon } from "lucide-react";
import { type AnimationEvent, createElement, isValidElement, type ReactElement, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { motionIsReduced } from "../settings/motion";

export type IconChoice = LucideIcon | ReactElement;

interface Shown {
  state: string | number | boolean;
  round: number;
}

interface Leaving {
  icon: IconChoice;
  round: number;
}

interface IconSwapProps {
  state: string | number | boolean;
  icon: IconChoice;
  className?: string;
}

const glyph = (icon: IconChoice) => (isValidElement(icon) ? icon : createElement(icon));

export function IconSwap({ state, icon, className }: IconSwapProps) {
  const [shown, setShown] = useState<Shown>({ state, round: 0 });
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const previous = useRef<IconChoice>(icon);
  const out = useRef<HTMLSpanElement | null>(null);

  if (state !== shown.state) {
    setLeaving({ icon: previous.current, round: shown.round });
    setShown({ state, round: shown.round + 1 });
  }

  useLayoutEffect(() => {
    previous.current = icon;
  }, [icon]);

  useEffect(() => {
    if (leaving !== null && (motionIsReduced() || !out.current?.getAnimations?.().length)) setLeaving(null);
  }, [leaving]);

  const finish = useCallback((event: AnimationEvent<HTMLSpanElement>) => {
    if (event.target === event.currentTarget) setLeaving(null);
  }, []);

  return (
    <span aria-hidden data-slot="icon-swap" className={cn("inline-grid shrink-0 place-items-center", className)}>
      {leaving && (
        <span key={`out-${leaving.round}`} ref={out} data-icon-swap="out" onAnimationEnd={finish}>
          {glyph(leaving.icon)}
        </span>
      )}
      <span key={`in-${shown.round}`} data-icon-swap={shown.round > 0 ? "in" : undefined}>
        {glyph(icon)}
      </span>
    </span>
  );
}
