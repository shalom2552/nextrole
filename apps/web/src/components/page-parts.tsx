import { type ComponentProps, createContext, type ReactNode, useContext } from "react";
import { cn } from "@/lib/utils";

export const SidePanelContext = createContext<HTMLElement | null>(null);

export function useSidePanelSlot(): HTMLElement | null {
  return useContext(SidePanelContext);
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
