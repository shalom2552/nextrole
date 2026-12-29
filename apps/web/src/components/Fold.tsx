import { copy } from "@nextrole/shared";
import { createContext, type ReactNode, type RefObject, useCallback, useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { canMove } from "../settings/motion";
import { FoldButton } from "./FoldButton";
import { useHeightSlide } from "./height-motion";
import { letFadeMove } from "./scroll-edges";

const words = copy.common.components.fold;

interface FoldState {
  box: RefObject<HTMLDivElement | null>;
  contentId: string;
  open: boolean;
  over: boolean;
  show: (open: boolean) => void;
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
  const folded = useRef(false);
  useLayoutEffect(() => {
    if (open || !folded.current) return;
    folded.current = false;
    root.current?.scrollIntoView({ block: "nearest", behavior: canMove(root.current) ? "smooth" : "auto" });
  }, [open]);
  const box = useHeightSlide<HTMLDivElement>(open);
  const show = useCallback(
    (next: boolean) => {
      folded.current = !next;
      letFadeMove(box.current);
      setOpen(next);
    },
    [box],
  );
  return (
    <FoldContext value={{ box, contentId, open, over, show, setOver }}>
      <div ref={root} data-slot="fold" className={cn("flex w-full min-w-0 flex-col", className)}>
        {children}
      </div>
    </FoldContext>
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
  const { box, contentId, open, over, show, setOver } = fold;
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
  }, [setOver, box]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: it hears focus moving into the content, which keys already reach, and opens so the focused part shows.
    <div
      ref={box}
      id={contentId}
      data-slot="fold-content"
      data-open={open || undefined}
      data-more={over && !open ? "end" : undefined}
      onFocus={() => {
        if (!open) show(true);
      }}
      className={cn(over && "edge-fade-y", className)}
    >
      <div ref={content}>{children}</div>
    </div>
  );
}

export function FoldTrigger({ className }: { className?: string }) {
  const { contentId, open, over, show } = useFold();
  if (!over) return null;
  return (
    <FoldButton open={open} controls={contentId} opensBelow onClick={() => show(!open)} className={cn("text-muted-foreground hover:text-foreground", className)}>
      {open ? words.less : words.more}
    </FoldButton>
  );
}
