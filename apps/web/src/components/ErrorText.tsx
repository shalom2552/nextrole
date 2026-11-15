import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ErrorText({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className={cn("text-caption text-destructive", className)}>
      {children}
    </p>
  );
}
