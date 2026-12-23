import { type ComponentProps, createContext, type ReactNode, useContext, useState } from "react";
import { cn } from "@/lib/utils";
import type { Breakpoint } from "../hooks/use-below";
import type { Exit } from "../hooks/use-exit";
import { dockedPanelScrollerProps } from "./page-scroller";

export const SidePanelContext = createContext<HTMLElement | null>(null);
const DockFromContext = createContext<Breakpoint>("xl");

export function useSidePanelSlot(): HTMLElement | null {
  return useContext(SidePanelContext);
}

export function useDockFrom(): Breakpoint {
  return useContext(DockFromContext);
}

export function SectionDescription({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <p id={id} data-slot="section-description" className={cn("max-w-prose text-help text-muted-foreground", className)}>
      {children}
    </p>
  );
}

export function ActionRow({ className, ...props }: ComponentProps<"div">) {
  return <div data-action-row="" className={cn("flex min-h-control items-center gap-buttons", className)} {...props} />;
}

export function WithSidePanel({
  slot,
  frame,
  dockFrom = "xl",
  className,
  children,
}: {
  slot?: string;
  frame?: (element: HTMLElement | null) => void;
  dockFrom?: Breakpoint;
  className?: string;
  children: ReactNode;
}) {
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  return (
    <div ref={frame} data-slot={slot} className={cn("flex w-full flex-1 overflow-x-clip md:min-h-0", className)}>
      <DockFromContext.Provider value={dockFrom}>
        <SidePanelContext.Provider value={panel}>{children}</SidePanelContext.Provider>
      </DockFromContext.Provider>
      <div ref={setPanel} data-slot="side-panel-slot" className="relative flex shrink-0 flex-col empty:hidden" />
    </div>
  );
}

export function DockedPanel({ exit, labelledBy, children }: { exit: Exit<unknown>["props"]; labelledBy: string; children: ReactNode }) {
  return (
    <aside {...exit} aria-labelledby={labelledBy} data-slot="docked-panel" className="flex w-side-panel shrink-0 flex-col border-l bg-background [--spacing-card:var(--spacing-calendar-panel-x)]">
      <div {...dockedPanelScrollerProps} className="flex min-h-0 flex-1 flex-col gap-calendar-panel-gap overflow-y-auto overscroll-contain py-calendar-panel-y">
        {children}
      </div>
    </aside>
  );
}

export function PanelHead({ id, title, caption, className }: { id: string; title: string; caption?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col px-card", className)}>
      <h2 id={id} className="truncate text-dialog-title">
        {title}
      </h2>
      {caption && <p className="text-caption text-muted-foreground">{caption}</p>}
    </div>
  );
}
