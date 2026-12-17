import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface MovingNode {
  host: HTMLElement;
  focused: HTMLElement | null;
}

export function useMovingNode(children: ReactNode) {
  const [node] = useState<MovingNode>(() => ({ host: document.createElement("div"), focused: null }));
  return { node, mounted: createPortal(children, node.host) };
}

export function MovingPlace({ node, className }: { node: MovingNode; className?: string }) {
  const place = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    place.current?.append(node.host);
    node.focused?.focus({ preventScroll: true });
    node.focused = null;
    return () => {
      const active = document.activeElement;
      node.focused = active instanceof HTMLElement && node.host.contains(active) ? active : null;
    };
  }, [node]);
  return <div ref={place} className={className} />;
}
