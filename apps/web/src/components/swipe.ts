export type Step = -1 | 1;

export interface SwipeMove {
  startX: number;
  width: number;
  dx: number;
  dy: number;
  ms: number;
}

const swipeEdge = 24;
const far = 64;
const flick = { distance: 24, speed: 0.4 };
const sideways = 2;

export const byEdge = (startX: number, width: number) => startX < swipeEdge || startX > width - swipeEdge;

export function swipeStep({ startX, width, dx, dy, ms }: SwipeMove): Step | null {
  if (byEdge(startX, width)) return null;
  const across = Math.abs(dx);
  if (across < sideways * Math.abs(dy)) return null;
  const fast = across >= flick.distance && across / Math.max(ms, 1) >= flick.speed;
  if (across < far && !fast) return null;
  return dx < 0 ? 1 : -1;
}
