import { type AnimationEvent, useCallback, useState } from "react";

export function useConfirmPulse(active: boolean) {
  const [was, setWas] = useState(active);
  const [pulsing, setPulsing] = useState(false);

  if (active !== was) {
    setWas(active);
    setPulsing(active);
  }

  const onAnimationEnd = useCallback((event: AnimationEvent<Element>) => {
    if (event.target === event.currentTarget || (event.target instanceof Element && event.target.closest("[data-confirm]") === event.currentTarget)) {
      setPulsing(false);
    }
  }, []);

  return {
    "data-confirm": pulsing ? "" : undefined,
    onAnimationEnd,
  } as const;
}
