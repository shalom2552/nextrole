import { type ComponentProps, memo, type ReactNode, type RefObject, useRef } from "react";
import { cn } from "@/lib/utils";
import { useBelow } from "../hooks/use-below";
import { scrollerOf } from "./page-scroller";
import type { PageNavItem } from "./PageNav";
import { SegmentedNav } from "./SegmentedNav";
import type { Step } from "./swipe";
import { type Slide, type Slides, useTabSlide } from "./tab-slide";

export function placeBeside(panel: HTMLElement | null) {
  if (!panel) return;
  const top = `${scrollerOf(panel).scrollTop}px`;
  for (const pane of panel.querySelectorAll<HTMLElement>("[data-beside]")) pane.style.top = top;
}

const BesidePage = memo(function BesidePage({ step, className, content }: { step: Step; className: string; content: () => ReactNode }) {
  return (
    <div
      ref={(pane) => {
        if (pane) pane.style.top = `${scrollerOf(pane).scrollTop}px`;
      }}
      inert
      aria-hidden
      data-beside=""
      className={cn(className, "absolute inset-x-0 overflow-clip", step === 1 ? "translate-x-full" : "-translate-x-full")}
    >
      {content()}
    </div>
  );
});

interface SlidePanelProps extends Omit<ComponentProps<"div">, "ref"> {
  panel: RefObject<HTMLDivElement | null>;
  phone: boolean;
  slides: Slides;
  items: readonly Slide[];
  beside: string;
  bounded?: boolean;
}

export function SlidePanel({ panel, phone, slides, items, beside, bounded = false, className, children, ...panelProps }: SlidePanelProps) {
  const previous = slides.previous === undefined ? undefined : items[slides.previous]?.content;
  const next = slides.next === undefined ? undefined : items[slides.next]?.content;
  return (
    <div
      ref={panel}
      {...panelProps}
      onPointerDown={phone ? () => placeBeside(panel.current) : undefined}
      className={cn("relative", className, phone && "touch-pan-y touch-pinch-zoom overflow-x-clip")}
    >
      <div data-pager={phone ? "" : undefined} className={cn("flex flex-1 flex-col", bounded && "md:min-h-0")}>
        {children}
        {previous && <BesidePage key={slides.previous} step={-1} className={beside} content={previous} />}
        {next && <BesidePage key={slides.next} step={1} className={beside} content={next} />}
      </div>
    </div>
  );
}

interface TabPagesProps extends Omit<ComponentProps<"div">, "ref"> {
  label: string;
  items: readonly PageNavItem[];
  strip: (segmented: ReactNode, phone: boolean) => ReactNode;
  beside: string;
  ready?: boolean;
}

export function TabPages({ label, items, strip, beside, ready, children, ...panelProps }: TabPagesProps) {
  const phone = useBelow("md");
  const panel = useRef<HTMLDivElement>(null);
  const tabs = useTabSlide(panel, items, phone, ready);
  const segmented = phone ? (
    <SegmentedNav
      label={label}
      items={items}
      at={tabs.shown}
      pick={(index) => {
        placeBeside(panel.current);
        tabs.pick(index);
      }}
    />
  ) : (
    <SegmentedNav label={label} items={items} />
  );
  return (
    <>
      {strip(segmented, phone)}
      <SlidePanel panel={panel} phone={phone} slides={tabs} items={items} beside={beside} {...panelProps}>
        {children}
      </SlidePanel>
    </>
  );
}
