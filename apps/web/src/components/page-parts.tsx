import { type ComponentProps, createContext, type ReactNode, useContext, useState } from "react";
import { cn } from "@/lib/utils";
import type { Breakpoint } from "../hooks/use-below";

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
    <p id={id} className={cn("max-w-prose text-help text-muted-foreground", className)}>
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
    <div ref={frame} data-slot={slot} className={cn("flex w-full flex-1 md:min-h-0", className)}>
      <DockFromContext.Provider value={dockFrom}>
        <SidePanelContext.Provider value={panel}>{children}</SidePanelContext.Provider>
      </DockFromContext.Provider>
      <div ref={setPanel} data-slot="side-panel-slot" className="relative flex shrink-0 flex-col empty:hidden" />
    </div>
  );
}
