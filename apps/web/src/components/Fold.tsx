import { copy } from "@nextrole/shared";
import { createContext, type ReactNode, type RefObject, useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/utils";
import { canMove, durationOf } from "../settings/motion";
import { FoldButton } from "./FoldButton";

const words = copy.common.components.fold;

interface FoldState {
  root: RefObject<HTMLDivElement | null>;
  contentId: string;
  open: boolean;
  over: boolean;
  setOpen: (open: boolean) => void;
  setOver: (over: boolean) => void;
}

const FoldContext = createContext<FoldState | null>(null);

function useFold() {
  const state = useContext(FoldContext);
  if (!state) throw new Error("A Fold part must sit inside a Fold.");
  return state;
}

export function Fold({ className, children }: { className?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const contentId = useId();
  const [open, setOpen] = useState(false);
  const [over, setOver] = useState(false);
  return (
    <FoldContext value={{ root, contentId, open, over, setOpen, setOver }}>
      <div ref={root} data-slot="fold" className={cn("flex w-full min-w-0 flex-col", className)}>
        {children}
      </div>
    </FoldContext>
  );
}

function slideHeight(box: Element | null | undefined, change: () => void) {
  if (!(box instanceof HTMLElement) || !canMove(box)) return flushSync(change);
  const from = box.getBoundingClientRect().height;
  flushSync(change);
  const to = box.getBoundingClientRect().height;
  if (Math.abs(to - from) < 1) return;
  const root = getComputedStyle(document.documentElement);
  box.animate(
    { height: [`${from}px`, `${to}px`], maxHeight: ["none", "none"], overflow: ["clip", "clip"] },
    { duration: durationOf(root, "--duration-surface"), easing: root.getPropertyValue("--ease-out") || "ease-out" },
  );
}

const capOf = (box: Element) => Number.parseFloat(getComputedStyle(box).getPropertyValue("--fold-cap"));

interface FoldContentProps {
  className?: string;
  children: ReactNode;
}

export function FoldContent({ className, children }: FoldContentProps) {
  const fold = useContext(FoldContext);
  return fold ? (
    <FoldBox fold={fold} className={className}>
      {children}
    </FoldBox>
  ) : (
    children
  );
}

function FoldBox({ fold, className, children }: FoldContentProps & { fold: FoldState }) {
  const { contentId, open, over, setOpen, setOver } = fold;
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const at = box.current;
    const inner = content.current;
    if (!at || !inner) return;
    const measure = () => setOver(inner.offsetHeight > capOf(at));
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(inner);
    watch.observe(at);
    return () => watch.disconnect();
  }, [setOver]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it hears focus moving into the content, which keys already reach, and opens so the focused part shows.
    <div
      ref={box}
      id={contentId}
      data-slot="fold-content"
      data-open={open || undefined}
      data-more={over && !open ? "end" : undefined}
      onFocus={() => setOpen(true)}
      className={cn(over && !open && "edge-fade-y", className)}
    >
      <div ref={content}>{children}</div>
    </div>
  );
}

export function FoldTrigger({ className }: { className?: string }) {
  const { root, contentId, open, over, setOpen } = useFold();
  if (!over) return null;
  const toggle = () => {
    const box = root.current?.querySelector('[data-slot="fold-content"]');
    slideHeight(box, () => setOpen(!open));
    if (open) root.current?.scrollIntoView({ block: "nearest" });
  };
  return (
    <FoldButton open={open} controls={contentId} opensBelow onClick={toggle} className={cn("text-muted-foreground hover:text-foreground", className)}>
      {open ? words.less : words.more}
    </FoldButton>
  );
}
